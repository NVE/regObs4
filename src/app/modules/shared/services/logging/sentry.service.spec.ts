import { HttpErrorResponse } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Capacitor } from '@capacitor/core';
import * as Sentry from '@sentry/angular';
import type { CaptureContext, Event as SentryEvent } from '@sentry/angular';
import * as SentryCapacitor from '@sentry/capacitor';
import { AppMode } from 'src/app/modules/common-core/models';
import { injectMock, provideMock } from 'src/testing/provide-mock';
import { initSentryWithFakeTransport } from 'src/testing/sentry-test-transport';
import version from '../../../../../environments/version.json';
import { FileLoggingService } from './file-logging.service';
import { LogLevel } from './log-level.model';
import { SentryService } from './sentry.service';

type CaptureExceptionHint = Parameters<typeof Sentry.captureException>[1];

// Sentry er globalt og kan ikke injiseres. Her sendes ingenting til Sentry: vi ser bare hva SentryService
// ville sendt, gjennom de beskyttede wrapper-metodene.
@Injectable()
class SentryServiceWithoutSentry extends SentryService {
  readonly addBreadcrumbSpy = vi.fn<(breadcrumb: Sentry.Breadcrumb) => void>();
  readonly captureMessageSpy = vi.fn<(message: string, context?: CaptureContext) => void>();
  readonly captureExceptionSpy = vi.fn<(exception: unknown, hint?: CaptureExceptionHint) => void>();
  readonly consoleErrorSpy = vi.fn<(value: unknown) => void>();

  protected override sentryAddBreadcrumb(breadcrumb: Sentry.Breadcrumb): void {
    this.addBreadcrumbSpy(breadcrumb);
  }
  protected override sentryCaptureMessage(message: string, context?: CaptureContext): void {
    this.captureMessageSpy(message, context);
  }
  protected override sentryCaptureException(exception: unknown, hint?: CaptureExceptionHint): void {
    this.captureExceptionSpy(exception, hint);
  }
  protected override consoleError(value: unknown): void {
    this.consoleErrorSpy(value);
  }
}

// Ekte Sentry med en falsk transport, så vi ser hendelsene slik de ville blitt sendt.
@Injectable()
class SentryServiceWithFakeTransport extends SentryService {
  sentEvents: SentryEvent[] = [];
  readonly sentryInitSpy = vi.fn<(options: SentryCapacitor.CapacitorOptions) => void>();
  readonly consoleErrorSpy = vi.fn<(value: unknown) => void>();

  protected override sentryInit(options: SentryCapacitor.CapacitorOptions): void {
    this.sentryInitSpy(options);
    this.sentEvents = initSentryWithFakeTransport(options, (fakeOptions) =>
      SentryCapacitor.init(fakeOptions, Sentry.init)
    );
  }
  protected override consoleError(value: unknown): void {
    this.consoleErrorSpy(value);
    super.consoleError(value);
  }
}

describe('SentryService', () => {
  let service: SentryServiceWithoutSentry;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [SentryServiceWithoutSentry, provideMock(FileLoggingService, { log: vi.fn() })],
    });
    service = TestBed.inject(SentryServiceWithoutSentry);
  });

  describe('HttpErrorResponse handling', () => {
    it('captures an HttpErrorResponse at error level as a message with the response details', () => {
      const httpError = new HttpErrorResponse({
        status: 404,
        statusText: 'Not Found',
        url: '/api/test',
        error: { message: 'Resource not found' },
      });

      service.log('Test error', httpError, LogLevel.Error, 'TEST_TAG');

      expect(service.captureMessageSpy).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          level: 'error',
          extra: expect.objectContaining({
            status: 404,
            statusText: 'Not Found',
            url: '/api/test',
            error: { message: 'Resource not found' },
          }),
        })
      );
    });

    it('captures an HttpErrorResponse at warning level as a message', () => {
      const httpError = new HttpErrorResponse({
        status: 500,
        statusText: 'Server Error',
        url: '/api/data',
      });

      service.log('Server issue', httpError, LogLevel.Warning, 'TEST_TAG');

      expect(service.captureMessageSpy).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          level: 'warning',
          extra: expect.objectContaining({ status: 500, statusText: 'Server Error', url: '/api/data' }),
        })
      );
    });

    it('captures the inner Error as an exception when the HttpErrorResponse contains one', () => {
      const innerError = new Error('Inner error with stack');
      const httpError = new HttpErrorResponse({
        status: 500,
        statusText: 'Internal Server Error',
        url: '/api/crash',
        error: innerError,
      });

      service.log('HTTP error with Error', httpError, LogLevel.Error, 'TEST_TAG');

      expect(service.captureExceptionSpy).toHaveBeenCalledWith(
        innerError,
        expect.objectContaining({
          level: 'error',
          extra: expect.objectContaining({
            status: 500,
            statusText: 'Internal Server Error',
            url: '/api/crash',
            error: innerError,
          }),
        })
      );
    });

    // Status 0 (f.eks. uten nett) får ingen særbehandling. Logges det som error, mangler forespørselen
    // feilhåndtering, og det vil vi se i Sentry.
    const offlineError = () =>
      new HttpErrorResponse({
        status: 0,
        statusText: 'Unknown Error',
        url: 'https://api.regobs.no/v6/Search',
        error: new ProgressEvent('error'),
      });

    it('sends status 0 logged at error level to Sentry like any other HTTP error', () => {
      service.log(undefined, offlineError(), LogLevel.Error, 'TEST_TAG');

      expect(service.captureMessageSpy).toHaveBeenCalledWith(
        'Http failure response for https://api.regobs.no/v6/Search: 0 Unknown Error',
        expect.objectContaining({
          level: 'error',
          extra: expect.objectContaining({ status: 0, url: 'https://api.regobs.no/v6/Search' }),
        })
      );
    });

    it('sends an unhandled status 0 to Sentry as an unhandled exception', () => {
      service.unhandledError(offlineError(), 'UnhandledException', 'Unhandled exception occurred in app.');

      expect(service.captureExceptionSpy).toHaveBeenCalledWith(
        'Http failure response for https://api.regobs.no/v6/Search: 0 Unknown Error',
        expect.objectContaining({ mechanism: expect.objectContaining({ handled: false }) })
      );
    });

    it('still captures 5xx responses at error level', () => {
      const httpError = new HttpErrorResponse({
        status: 503,
        statusText: 'Service Unavailable',
        url: 'https://api.regobs.no/v6/Search',
      });

      service.log(undefined, httpError, LogLevel.Error, 'UnhandledException');

      expect(service.captureMessageSpy).toHaveBeenCalledWith(
        'Http failure response for https://api.regobs.no/v6/Search: 503 Service Unavailable',
        expect.objectContaining({ level: 'error', extra: expect.objectContaining({ status: 503 }) })
      );
    });

    it('does not send an HttpErrorResponse at info level to Sentry', () => {
      const httpError = new HttpErrorResponse({ status: 404, statusText: 'Not Found' });

      service.log('Info message', httpError, LogLevel.Info, 'TEST_TAG');

      expect(service.captureMessageSpy).not.toHaveBeenCalled();
      expect(service.captureExceptionSpy).not.toHaveBeenCalled();
    });
  });

  describe('Error handling (non-HTTP)', () => {
    it('captures a regular Error at error level as an exception', () => {
      const error = new Error('Regular error');

      service.log('Something failed', error, LogLevel.Error, 'TEST_TAG');

      expect(service.captureExceptionSpy).toHaveBeenCalledWith(error, undefined);
    });

    it('does not capture a regular Error at warning level', () => {
      service.log('Warning message', new Error('Warning error'), LogLevel.Warning, 'TEST_TAG');

      expect(service.captureExceptionSpy).not.toHaveBeenCalled();
      expect(service.captureMessageSpy).not.toHaveBeenCalled();
    });

    it.each([0, false, '', null, undefined])(
      'captures an unhandled error even when the thrown value is %j',
      (thrown) => {
        service.unhandledError(thrown, 'TEST_TAG', 'Unhandled');

        expect(service.captureExceptionSpy).toHaveBeenCalledWith(
          thrown,
          expect.objectContaining({ mechanism: expect.objectContaining({ handled: false }) })
        );
      }
    );

    it('writes an unhandled error to the console', () => {
      const error = new Error('uhåndtert');

      service.unhandledError(error, 'TEST_TAG', 'Unhandled');

      expect(service.consoleErrorSpy).toHaveBeenCalledWith(error);
    });

    it('does not capture an explicit error log without an error', () => {
      service.log('Something failed', undefined, LogLevel.Error, 'TEST_TAG');

      expect(service.captureExceptionSpy).not.toHaveBeenCalled();
    });
  });

  describe('Breadcrumb handling', () => {
    it('adds a breadcrumb for a message at error level', () => {
      service.log('Test message', null, LogLevel.Error, 'TEST_TAG');

      expect(service.addBreadcrumbSpy).toHaveBeenCalledWith(
        expect.objectContaining({ category: 'TEST_TAG', message: 'Test message', level: 'error' })
      );
    });

    it('adds optionalParams to the breadcrumb as data', () => {
      const params = { userId: 123, action: 'save' };

      service.log('User action', null, LogLevel.Info, 'TEST_TAG', params);

      expect(service.addBreadcrumbSpy).toHaveBeenCalledWith(
        expect.objectContaining({ category: 'TEST_TAG', message: 'User action', level: 'info', data: params })
      );
    });

    it('does not add a breadcrumb at debug level', () => {
      service.log('Debug message', null, LogLevel.Debug, 'TEST_TAG');

      expect(service.addBreadcrumbSpy).not.toHaveBeenCalled();
    });
  });

  it('passes every log call on to FileLoggingService', () => {
    const error = new Error('Test');

    service.log('Message', error, LogLevel.Error, 'TAG', { extra: 'data' });

    expect(injectMock(FileLoggingService).log).toHaveBeenCalledWith('Message', error, LogLevel.Error, 'TAG', {
      extra: 'data',
    });
  });
});

describe('SentryService Sentry setup', () => {
  let service: SentryServiceWithFakeTransport;

  const captureTestEvent = async () => {
    Sentry.captureMessage('test event');
    await Sentry.flush();
    return service.sentEvents[service.sentEvents.length - 1];
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [SentryServiceWithFakeTransport, provideMock(FileLoggingService, { log: vi.fn() })],
    });
    service = TestBed.inject(SentryServiceWithFakeTransport);
  });

  afterEach(async () => {
    // Sentry er globalt, så hver test starter med en ny klient
    Sentry.setUser(null);
    await Sentry.close();
  });

  it.each([
    { appMode: AppMode.Prod, environment: 'regObs' },
    { appMode: AppMode.Demo, environment: 'demo regObs' },
    { appMode: AppMode.Test, environment: 'test regObs' },
  ])(
    "sends events with web release, dist and environment '$environment' for $appMode",
    async ({ appMode, environment }) => {
      service.configureLogging(appMode);

      const event = await captureTestEvent();

      expect(event.release).toBe(`web@${version.version}`);
      expect(event.dist).toBe(version.revision);
      expect(event.environment).toBe(environment);
    }
  );

  it('sends events with the app release on native platforms', async () => {
    vi.spyOn(Capacitor, 'getPlatform').mockReturnValue('android');
    service.configureLogging(AppMode.Prod);

    const event = await captureTestEvent();

    expect(event.release).toBe(`app@${version.version}`);
  });

  it('initialises Sentry only once', () => {
    service.configureLogging(AppMode.Prod);
    service.configureLogging(AppMode.Demo);
    service.configureLogging(AppMode.Prod);

    expect(service.sentryInitSpy).toHaveBeenCalledOnce();
  });

  it('sends events with the new environment after appMode changes', async () => {
    service.configureLogging(AppMode.Prod);
    service.configureLogging(AppMode.Demo);

    const event = await captureTestEvent();

    expect(event.environment).toBe('demo regObs');
    expect(event.release).toBe(`web@${version.version}`);
  });

  it('does not capture errors from BrowserApiErrors, so AppErrorHandler is the only path for errors in Angular', () => {
    service.configureLogging(AppMode.Prod);

    const integrationNames = Sentry.getClient()
      .getOptions()
      .integrations.map((integration) => integration.name);
    expect(integrationNames).toContain('GlobalHandlers');
    expect(integrationNames).not.toContain('BrowserApiErrors');
  });

  it('adds the observer ID, and nothing else, to events after setUser', async () => {
    service.configureLogging(AppMode.Prod);

    service.setUser(1234);
    service.log('Error', new Error('error with user'), LogLevel.Error);
    await Sentry.flush();

    expect(service.sentEvents).toHaveLength(1);
    expect(service.sentEvents[0].user).toEqual({ id: '1234' });
  });

  it('removes the user from events after logout', async () => {
    service.configureLogging(AppMode.Prod);

    service.setUser(1234);
    service.setUser(undefined);
    service.log('Error', new Error('error after logout'), LogLevel.Error);
    await Sentry.flush();

    expect(service.sentEvents).toHaveLength(1);
    expect(service.sentEvents[0].user?.id).toBeUndefined();
  });

  it('sends an unhandled HttpErrorResponse without an Error inside as an unhandled exception with its message', async () => {
    service.configureLogging(AppMode.Prod);
    const httpError = new HttpErrorResponse({
      status: 503,
      statusText: 'Service Unavailable',
      url: 'https://api.regobs.no/v6/Search',
    });

    service.unhandledError(httpError, 'UnhandledException');
    await Sentry.flush();

    expect(service.sentEvents).toHaveLength(1);
    const event = service.sentEvents[0];
    expect(event.level).toBe('error');
    expect(event.extra).toEqual(expect.objectContaining({ status: 503, url: 'https://api.regobs.no/v6/Search' }));
    expect(event.exception.values[0].value).toBe(
      'Http failure response for https://api.regobs.no/v6/Search: 503 Service Unavailable'
    );
    expect(event.exception.values[0].mechanism).toEqual(
      expect.objectContaining({ handled: false, type: 'auto.function.angular.error_handler' })
    );
  });

  it('adds one breadcrumb for an unhandled error, without a console breadcrumb from writing it to the console', async () => {
    service.configureLogging(AppMode.Prod);
    Sentry.getIsolationScope().clearBreadcrumbs();
    Sentry.getCurrentScope().clearBreadcrumbs();

    service.unhandledError(new Error('uhåndtert'), 'UnhandledException', 'Unhandled exception occurred in app.');
    const nextEvent = await captureTestEvent();

    expect(service.consoleErrorSpy).toHaveBeenCalled();
    // HTTP-breadcrumbs tas ikke med: testløperen henter filer mens testen kjører, og de blir
    // xhr- og fetch-breadcrumbs som ikke har noe med testen å gjøre.
    const ignoredCategories = ['sentry.event', 'xhr', 'fetch'];
    const breadcrumbs = (nextEvent.breadcrumbs ?? []).filter((b) => !ignoredCategories.includes(b.category ?? ''));
    expect(breadcrumbs).toEqual([
      expect.objectContaining({ category: 'UnhandledException', message: 'Unhandled exception occurred in app.' }),
    ]);
  });
});
