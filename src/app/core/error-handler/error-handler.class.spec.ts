import { Component, ErrorHandler, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import * as Sentry from '@sentry/angular';
import type { Event as SentryEvent } from '@sentry/angular';
import { AppErrorHandler } from './error-handler.class';
import { LoggingService } from '../../modules/shared/services/logging/logging.service';
import { SentryService } from '../../modules/shared/services/logging/sentry.service';
import { FileLoggingService } from '../../modules/shared/services/logging/file-logging.service';
import { initSentryWithFakeTransport } from '../helpers/sentry-test-transport';

@Component({
  selector: 'app-throwing',
  template: `<button (click)="throwFromHandler()">Kast</button>`,
})
class ThrowingComponent {
  thrown: unknown;

  throwFromHandler() {
    throw this.thrown;
  }
}

// Kjører feilen gjennom ekte Sentry-SDK (samme standard-integrasjoner som i produksjon) og teller
// hvor mange hendelser som sendes og hvor mange SDK-en forkaster selv (f.eks. Dedupe -> event_processor).
describe('AppErrorHandler med Sentry', () => {
  let sentEvents: SentryEvent[];
  let droppedReasons: string[];
  let originalOnError: OnErrorEventHandler;
  let originalOnUnhandledRejection: typeof window.onunhandledrejection;

  beforeAll(() => {
    // Jasmine bruker window.onerror for å feile testen ved ukjente feil. Vi fjerner den mens Sentry
    // eier de globale handlerne, slik at en feil som slipper ut til nettleseren ikke feiler testen.
    // Det må skje før første Sentry.init: Sentry husker forrige window.onerror én gang per side og kaller
    // den etterpå, så den kan ikke kobles fra i én enkelt test.
    originalOnError = window.onerror;
    originalOnUnhandledRejection = window.onunhandledrejection;
    window.onerror = null;
  });

  afterAll(async () => {
    await Sentry.close();
    window.onerror = originalOnError;
    window.onunhandledrejection = originalOnUnhandledRejection;
  });

  beforeEach(() => {
    droppedReasons = [];
    sentEvents = initSentryWithFakeTransport();
    const client = Sentry.getClient();
    const recordDroppedEvent = client.recordDroppedEvent.bind(client);
    spyOn(client, 'recordDroppedEvent').and.callFake((reason, category, event) => {
      droppedReasons.push(reason);
      recordDroppedEvent(reason, category, event);
    });

    TestBed.configureTestingModule({
      rethrowApplicationErrors: false,
      providers: [
        provideZonelessChangeDetection(),
        { provide: ErrorHandler, useClass: AppErrorHandler },
        { provide: LoggingService, useClass: SentryService },
        { provide: FileLoggingService, useValue: jasmine.createSpyObj('FileLoggingService', ['log']) },
      ],
    });
  });

  function clickThrowingButton(thrown: unknown) {
    const fixture = TestBed.createComponent(ThrowingComponent);
    fixture.componentInstance.thrown = thrown;
    fixture.detectChanges();
    (fixture.nativeElement as HTMLElement).querySelector('button').click();
  }

  const waitForTimers = () => new Promise((resolve) => setTimeout(resolve, 50));

  it('gir én Sentry-hendelse for en Error kastet i en Angular-handler', async () => {
    clickThrowingButton(new Error('feil i klikk'));
    await waitForTimers();

    expect(sentEvents.length).toBe(1);
    expect(droppedReasons).toEqual([]);
  });

  it('gir én Sentry-hendelse uten å forkaste en kopi når en ikke-Error kastes i en Angular-handler', async () => {
    clickThrowingButton('streng kastet i klikk');
    await waitForTimers();

    expect(sentEvents.length).toBe(1);
    expect(droppedReasons).toEqual([]);
  });

  it('sender en feil kastet i en Angular-handler som uhåndtert, slik Sentrys egen ErrorHandler gjør', async () => {
    clickThrowingButton(new Error('feil i klikk'));
    await waitForTimers();

    expect(sentEvents[0].exception.values[0].mechanism).toEqual(
      jasmine.objectContaining({ handled: false, type: 'auto.function.angular.error_handler' })
    );
  });

  it('sender en feil appen logger eksplisitt med LoggingService.error som håndtert', async () => {
    TestBed.inject(LoggingService).error(new Error('logget feil'), 'Test', 'Feil logget av appen');
    await waitForTimers();

    expect(sentEvents.length).toBe(1);
    expect(sentEvents[0].exception.values[0].mechanism.handled).toBeTrue();
  });

  it('fanger fortsatt en feil kastet utenfor Angular', async () => {
    setTimeout(() => {
      throw new Error('feil utenfor Angular');
    });
    await waitForTimers();

    expect(sentEvents.length).toBe(1);
    expect(sentEvents[0].exception.values[0].value).toBe('feil utenfor Angular');
  });

  it('fanger fortsatt en uhåndtert promise-avvisning utenfor Angular', async () => {
    // Jasmine sender også unhandledrejection videre til window.onerror, der Sentrys onerror-handler ligger.
    // Vi kobler den fra i denne testen, slik at bare Sentrys onunhandledrejection-handler kan fange avvisningen.
    const sentryOnError = window.onerror;
    window.onerror = () => true;
    try {
      window.dispatchEvent(
        new PromiseRejectionEvent('unhandledrejection', {
          promise: Promise.resolve(),
          reason: new Error('avvist promise'),
        })
      );
      await waitForTimers();
    } finally {
      window.onerror = sentryOnError;
    }

    expect(sentEvents.length).toBe(1);
    expect(sentEvents[0].exception.values[0].value).toBe('avvist promise');
    // Viser at det er Sentrys onunhandledrejection-handler som fanget den, ikke onerror.
    expect(sentEvents[0].exception.values[0].mechanism).toEqual(
      jasmine.objectContaining({ type: 'auto.browser.global_handlers.onunhandledrejection', handled: false })
    );
  });
});
