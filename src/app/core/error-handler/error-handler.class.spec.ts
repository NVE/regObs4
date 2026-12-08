import { Component, ErrorHandler } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import * as Sentry from '@sentry/angular';
import type { Event as SentryEvent } from '@sentry/angular';
import { AppErrorHandler } from './error-handler.class';
import { LoggingService } from '../../modules/shared/services/logging/logging.service';
import { SentryService } from '../../modules/shared/services/logging/sentry.service';
import { FileLoggingService } from '../../modules/shared/services/logging/file-logging.service';
import { ConsoleLoggingService } from '../../modules/shared/services/logging/console-logging.service';
import { initSentryWithFakeTransport } from 'src/testing/sentry-test-transport';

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

  // Ikke sett window.onerror eller window.onunhandledrejection tilbake etter testene. Sentry kobler seg på
  // dem bare én gang per side, så da ville Sentry mistet handlerne sine i suitene som kjører etterpå.
  afterAll(async () => {
    await Sentry.close();
  });

  beforeEach(() => {
    vi.spyOn(console, 'error').mockReturnValue(undefined); // Hold testutskriften ren
    droppedReasons = [];
    sentEvents = initSentryWithFakeTransport();
    const client = Sentry.getClient();
    const recordDroppedEvent = client.recordDroppedEvent.bind(client);
    vi.spyOn(client, 'recordDroppedEvent').mockImplementation((reason, category, event) => {
      droppedReasons.push(reason);
      recordDroppedEvent(reason, category, event);
    });

    TestBed.configureTestingModule({
      // TestBed kaster som standard feil fra ErrorHandler videre, slik at testen feiler. Vi slår det av,
      // så feilen bare går gjennom AppErrorHandler, slik den gjør i appen.
      rethrowApplicationErrors: false,
      providers: [
        { provide: ErrorHandler, useClass: AppErrorHandler },
        { provide: LoggingService, useClass: SentryService },
        {
          provide: FileLoggingService,
          useValue: {
            log: vi.fn().mockName('FileLoggingService.log'),
          },
        },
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
      expect.objectContaining({ handled: false, type: 'auto.function.angular.error_handler' })
    );
  });

  it('skriver en feil kastet i en Angular-handler til konsollen, siden den ikke kastes videre', async () => {
    // SentryService skriver med consoleSandbox, som går forbi en spion på console.error når Sentry er startet
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const sentryConsoleErrorSpy = vi.spyOn<any>(SentryService.prototype, 'consoleError').mockReturnValue(undefined);
    const error = new Error('feil i klikk');
    clickThrowingButton(error);
    await waitForTimers();

    expect(sentryConsoleErrorSpy).toHaveBeenCalledWith(error);
  });

  it('sender en feil appen logger eksplisitt med LoggingService.error som håndtert', async () => {
    TestBed.inject(LoggingService).error(new Error('logget feil'), 'Test', 'Feil logget av appen');
    await waitForTimers();

    expect(sentEvents.length).toBe(1);
    expect(sentEvents[0].exception.values[0].mechanism.handled).toBe(true);
  });

  // Ingen ekte throw her: Sentry kobler seg på window.onerror én gang per side og kaller Jasmines handler
  // etterpå, så en feil som slipper ut ville feilet testen. Vi sjekker i stedet at integrasjonen som
  // fanger feil utenfor Angular fortsatt er med.
  it('fanger fortsatt feil kastet utenfor Angular med GlobalHandlers', () => {
    expect(Sentry.getClient()?.getIntegrationByName('GlobalHandlers')).toBeDefined();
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
      expect.objectContaining({ type: 'auto.browser.global_handlers.onunhandledrejection', handled: false })
    );
  });
});

describe('AppErrorHandler i utvikling', () => {
  it('skriver en feil kastet i en Angular-handler til konsollen bare én gang', () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockReturnValue(undefined);
    TestBed.configureTestingModule({
      rethrowApplicationErrors: false,
      providers: [
        { provide: ErrorHandler, useClass: AppErrorHandler },
        { provide: LoggingService, useClass: ConsoleLoggingService },
      ],
    });
    const error = new Error('feil i klikk');

    const fixture = TestBed.createComponent(ThrowingComponent);
    fixture.componentInstance.thrown = error;
    fixture.detectChanges();
    (fixture.nativeElement as HTMLElement).querySelector('button').click();

    expect(vi.mocked(consoleErrorSpy).mock.calls.filter(([arg]) => arg === error).length).toBe(1);
  });
});
