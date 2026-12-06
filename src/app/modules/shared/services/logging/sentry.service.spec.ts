import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { SentryService } from './sentry.service';
import { FileLoggingService } from './file-logging.service';
import { LogLevel } from './log-level.model';
import * as Sentry from '@sentry/angular';
import type { Event as SentryEvent } from '@sentry/angular';
import { AppMode } from 'src/app/modules/common-core/models';
import version from '../../../../../environments/version.json';
import { LoggedInUser } from '../../../login/models/logged-in-user.model';
import * as SentryCapacitor from '@sentry/capacitor';
import { Capacitor } from '@capacitor/core';
import { initSentryWithFakeTransport } from 'src/app/core/helpers/sentry-test-transport';

describe('SentryService', () => {
  let service: SentryService;
  let fileLoggingService: jasmine.SpyObj<FileLoggingService>;
  let addBreadcrumbSpy: jasmine.Spy;
  let captureMessageSpy: jasmine.Spy;
  let captureExceptionSpy: jasmine.Spy;

  beforeEach(() => {
    fileLoggingService = jasmine.createSpyObj('FileLoggingService', ['log']);

    TestBed.configureTestingModule({
      providers: [SentryService, { provide: FileLoggingService, useValue: fileLoggingService }],
    });

    service = TestBed.inject(SentryService);

    // Spy on the protected Sentry wrapper methods
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    addBreadcrumbSpy = spyOn<any>(service, 'sentryAddBreadcrumb');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    captureMessageSpy = spyOn<any>(service, 'sentryCaptureMessage');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    captureExceptionSpy = spyOn<any>(service, 'sentryCaptureException');
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  describe('HttpErrorResponse handling', () => {
    it('should call captureMessage for HttpErrorResponse with Error level', () => {
      const httpError = new HttpErrorResponse({
        status: 404,
        statusText: 'Not Found',
        url: '/api/test',
        error: { message: 'Resource not found' },
      });

      service.log('Test error', httpError, LogLevel.Error, 'TEST_TAG');

      expect(captureMessageSpy).toHaveBeenCalledWith(
        jasmine.any(String),
        jasmine.objectContaining({
          level: 'error',
          extra: jasmine.objectContaining({
            status: 404,
            statusText: 'Not Found',
            url: '/api/test',
            error: { message: 'Resource not found' },
          }),
        })
      );
    });

    it('should call captureMessage for HttpErrorResponse with Warning level', () => {
      const httpError = new HttpErrorResponse({
        status: 500,
        statusText: 'Server Error',
        url: '/api/data',
      });

      service.log('Server issue', httpError, LogLevel.Warning, 'TEST_TAG');

      expect(captureMessageSpy).toHaveBeenCalledWith(
        jasmine.any(String),
        jasmine.objectContaining({
          level: 'warning',
          extra: jasmine.objectContaining({
            status: 500,
            statusText: 'Server Error',
            url: '/api/data',
          }),
        })
      );
    });

    it('should call captureException when HttpErrorResponse.error is an Error instance', () => {
      const innerError = new Error('Inner error with stack');
      const httpError = new HttpErrorResponse({
        status: 500,
        statusText: 'Internal Server Error',
        url: '/api/crash',
        error: innerError,
      });

      service.log('HTTP error with Error', httpError, LogLevel.Error, 'TEST_TAG');

      expect(captureExceptionSpy).toHaveBeenCalledWith(
        innerError,
        jasmine.objectContaining({
          level: 'error',
          extra: jasmine.objectContaining({
            status: 500,
            statusText: 'Internal Server Error',
            url: '/api/crash',
            error: innerError,
          }),
        })
      );
    });

    it('logs status 0 (offline) as a warning breadcrumb, not as a Sentry event', () => {
      const httpError = new HttpErrorResponse({
        status: 0,
        statusText: 'Unknown Error',
        url: 'https://api.regobs.no/v6/Search',
        error: new ProgressEvent('error'),
      });

      service.log(undefined, httpError, LogLevel.Error, 'UnhandledException');

      expect(captureMessageSpy).not.toHaveBeenCalled();
      expect(captureExceptionSpy).not.toHaveBeenCalled();
      expect(addBreadcrumbSpy).toHaveBeenCalledWith(
        jasmine.objectContaining({
          category: 'UnhandledException',
          message: 'Http failure response for https://api.regobs.no/v6/Search: 0 Unknown Error',
          level: 'warning',
          data: jasmine.objectContaining({ status: 0, url: 'https://api.regobs.no/v6/Search' }),
        })
      );
    });

    it("logs status 0 with the caller's message as one warning breadcrumb", () => {
      const httpError = new HttpErrorResponse({
        status: 0,
        statusText: 'Unknown Error',
        url: 'https://api.regobs.no/v6/Search',
        error: new ProgressEvent('error'),
      });

      service.unhandledError(httpError, 'UnhandledException', 'Unhandled exception occurred in app.');

      expect(captureExceptionSpy).not.toHaveBeenCalled();
      expect(addBreadcrumbSpy.calls.allArgs()).toEqual([
        [
          jasmine.objectContaining({
            category: 'UnhandledException',
            message:
              'Unhandled exception occurred in app.: Http failure response for https://api.regobs.no/v6/Search: 0 Unknown Error',
            level: 'warning',
            data: jasmine.objectContaining({ status: 0, url: 'https://api.regobs.no/v6/Search' }),
          }),
        ],
      ]);
    });

    it('still captures 5xx responses at error level', () => {
      const httpError = new HttpErrorResponse({
        status: 503,
        statusText: 'Service Unavailable',
        url: 'https://api.regobs.no/v6/Search',
      });

      service.log(undefined, httpError, LogLevel.Error, 'UnhandledException');

      expect(captureMessageSpy).toHaveBeenCalledWith(
        'Http failure response for https://api.regobs.no/v6/Search: 503 Service Unavailable',
        jasmine.objectContaining({ level: 'error', extra: jasmine.objectContaining({ status: 503 }) })
      );
    });

    it('should not send HttpErrorResponse to Sentry for Info level', () => {
      const httpError = new HttpErrorResponse({
        status: 404,
        statusText: 'Not Found',
      });

      service.log('Info message', httpError, LogLevel.Info, 'TEST_TAG');

      expect(captureMessageSpy).not.toHaveBeenCalled();
      expect(captureExceptionSpy).not.toHaveBeenCalled();
    });
  });

  describe('Error handling (non-HTTP)', () => {
    it('should call captureException for regular Error with Error level', () => {
      const error = new Error('Regular error');

      service.log('Something failed', error, LogLevel.Error, 'TEST_TAG');

      expect(captureExceptionSpy).toHaveBeenCalledWith(error, undefined);
    });

    it('should not capture regular Error with Warning level', () => {
      const error = new Error('Warning error');

      service.log('Warning message', error, LogLevel.Warning, 'TEST_TAG');

      expect(captureExceptionSpy).not.toHaveBeenCalled();
      expect(captureMessageSpy).not.toHaveBeenCalled();
    });

    [0, false, '', null, undefined].forEach((thrown) => {
      it(`should capture an unhandled error even when the thrown value is ${JSON.stringify(thrown)}`, () => {
        service.unhandledError(thrown, 'TEST_TAG', 'Unhandled');

        expect(captureExceptionSpy).toHaveBeenCalledWith(
          thrown,
          jasmine.objectContaining({ mechanism: jasmine.objectContaining({ handled: false }) })
        );
      });
    });

    it('writes an unhandled error to the console, also before Sentry is started', () => {
      const consoleErrorSpy = spyOn(console, 'error');
      const error = new Error('uhåndtert');

      service.unhandledError(error, 'TEST_TAG', 'Unhandled');

      expect(consoleErrorSpy).toHaveBeenCalledWith(error);
    });

    it('should not capture an explicit error log without an error', () => {
      service.log('Something failed', undefined, LogLevel.Error, 'TEST_TAG');

      expect(captureExceptionSpy).not.toHaveBeenCalled();
    });
  });

  describe('Breadcrumb handling', () => {
    it('should add breadcrumb for log with message and Error level', () => {
      service.log('Test message', null, LogLevel.Error, 'TEST_TAG');

      expect(addBreadcrumbSpy).toHaveBeenCalledWith(
        jasmine.objectContaining({
          category: 'TEST_TAG',
          message: 'Test message',
          level: 'error',
        })
      );
    });

    it('should add breadcrumb with optionalParams', () => {
      const params = { userId: 123, action: 'save' };

      service.log('User action', null, LogLevel.Info, 'TEST_TAG', params);

      expect(addBreadcrumbSpy).toHaveBeenCalledWith(
        jasmine.objectContaining({
          category: 'TEST_TAG',
          message: 'User action',
          level: 'info',
          data: params,
        })
      );
    });

    it('should not add breadcrumb for Debug level', () => {
      service.log('Debug message', null, LogLevel.Debug, 'TEST_TAG');

      expect(addBreadcrumbSpy).not.toHaveBeenCalled();
    });
  });

  describe('FileLoggingService integration', () => {
    it('should always call FileLoggingService.log', () => {
      const error = new Error('Test');

      service.log('Message', error, LogLevel.Error, 'TAG', { extra: 'data' });

      expect(fileLoggingService.log).toHaveBeenCalledWith('Message', error, LogLevel.Error, 'TAG', { extra: 'data' });
    });
  });

  describe('Sentry setup', () => {
    let sentEvents: SentryEvent[];

    const captureTestEvent = async () => {
      Sentry.captureMessage('test event');
      await Sentry.flush();
      return sentEvents[sentEvents.length - 1];
    };

    beforeEach(() => {
      sentEvents = [];
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      spyOn<any>(service, 'sentryInit').and.callFake((options: SentryCapacitor.CapacitorOptions) => {
        sentEvents = initSentryWithFakeTransport(options, (fakeOptions) =>
          SentryCapacitor.init(fakeOptions, Sentry.init)
        );
      });
      addBreadcrumbSpy.and.callThrough();
      captureMessageSpy.and.callThrough();
      captureExceptionSpy.and.callThrough();
    });

    afterEach(async () => {
      Sentry.setUser(null);
      await Sentry.close();
    });

    [
      { appMode: AppMode.Prod, environment: 'regObs' },
      { appMode: AppMode.Demo, environment: 'demo regObs' },
      { appMode: AppMode.Test, environment: 'test regObs' },
    ].forEach(({ appMode, environment }) => {
      it(`sends events with web release, dist and environment '${environment}' for ${appMode}`, async () => {
        service.configureLogging(appMode);

        const event = await captureTestEvent();

        expect(event.release).toBe(`web@${version.version}`);
        expect(event.dist).toBe(version.revision);
        expect(event.environment).toBe(environment);
      });
    });

    it('sends events with the app release on native platforms', async () => {
      spyOn(Capacitor, 'getPlatform').and.returnValue('android');
      service.configureLogging(AppMode.Prod);

      const event = await captureTestEvent();

      expect(event.release).toBe(`app@${version.version}`);
    });

    it('initialises Sentry only once', () => {
      service.configureLogging(AppMode.Prod);
      service.configureLogging(AppMode.Demo);
      service.configureLogging(AppMode.Prod);

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      expect((service as any).sentryInit).toHaveBeenCalledTimes(1);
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

    it("adds the user's email to events after setUser", async () => {
      service.configureLogging(AppMode.Prod);

      service.setUser({ email: 'test@example.com' } as LoggedInUser);
      service.log('Error', new Error('error with user'), LogLevel.Error);
      await Sentry.flush();

      expect(sentEvents.length).toBe(1);
      expect(sentEvents[0].user).toEqual(jasmine.objectContaining({ email: 'test@example.com' }));
    });

    it('removes the user from events after logout', async () => {
      service.configureLogging(AppMode.Prod);

      service.setUser({ isLoggedIn: true, email: 'test@example.com' });
      service.setUser({ isLoggedIn: false });
      service.log('Error', new Error('error after logout'), LogLevel.Error);
      await Sentry.flush();

      expect(sentEvents.length).toBe(1);
      expect(sentEvents[0].user?.email).toBeUndefined();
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

      expect(sentEvents.length).toBe(1);
      const event = sentEvents[0];
      expect(event.level).toBe('error');
      expect(event.extra).toEqual(jasmine.objectContaining({ status: 503, url: 'https://api.regobs.no/v6/Search' }));
      expect(event.exception.values[0].value).toBe(
        'Http failure response for https://api.regobs.no/v6/Search: 503 Service Unavailable'
      );
      expect(event.exception.values[0].mechanism).toEqual(
        jasmine.objectContaining({ handled: false, type: 'auto.function.angular.error_handler' })
      );
    });
  });
});
