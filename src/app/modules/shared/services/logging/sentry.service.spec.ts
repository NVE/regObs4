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

      expect(captureExceptionSpy).toHaveBeenCalledWith(error);
    });

    it('should not capture regular Error with Warning level', () => {
      const error = new Error('Warning error');

      service.log('Warning message', error, LogLevel.Warning, 'TEST_TAG');

      expect(captureExceptionSpy).not.toHaveBeenCalled();
      expect(captureMessageSpy).not.toHaveBeenCalled();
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

  describe('Sentry-oppsett', () => {
    afterEach(async () => {
      await Sentry.close();
    });

    [
      { appMode: AppMode.Prod, environment: 'regObs' },
      { appMode: AppMode.Demo, environment: 'demo regObs' },
      { appMode: AppMode.Test, environment: 'test regObs' },
    ].forEach(({ appMode, environment }) => {
      it(`setter release, dist og miljø '${environment}' for ${appMode}`, () => {
        service.configureLogging(appMode);

        const options = Sentry.getClient().getOptions();
        expect(options.release).toBe(`web@${version.version}`);
        expect(options.dist).toBe(version.revision);
        expect(options.environment).toBe(environment);
      });
    });

    it('initialiserer Sentry bare én gang når appMode ikke endrer seg', () => {
      service.configureLogging(AppMode.Prod);
      const client = Sentry.getClient();

      service.configureLogging(AppMode.Prod);

      expect(Sentry.getClient()).toBe(client);
    });

    it('bytter miljø uten å initialisere Sentry på nytt når appMode endres', () => {
      service.configureLogging(AppMode.Prod);
      const client = Sentry.getClient();

      service.configureLogging(AppMode.Demo);

      expect(Sentry.getClient()).toBe(client);
      expect(client.getOptions().environment).toBe('demo regObs');
    });

    it('fanger ikke feil fra BrowserApiErrors, slik at AppErrorHandler er eneste vei for feil i Angular', () => {
      service.configureLogging(AppMode.Prod);

      const integrationNames = Sentry.getClient()
        .getOptions()
        .integrations.map((integration) => integration.name);
      expect(integrationNames).toContain('GlobalHandlers');
      expect(integrationNames).not.toContain('BrowserApiErrors');
    });

    it('legger brukerens e-post på hendelser etter setUser', async () => {
      const sentEvents: SentryEvent[] = [];
      Sentry.init({
        dsn: 'https://public@sentry.invalid/1',
        transport: () => ({ send: () => Promise.resolve({}), flush: () => Promise.resolve(true) }),
        beforeSend: (event) => {
          sentEvents.push(event);
          return event;
        },
      });
      captureExceptionSpy.and.callThrough();

      service.setUser({ email: 'test@example.com' } as LoggedInUser);
      service.log('Feil', new Error('feil med bruker'), LogLevel.Error);
      await Sentry.flush();

      expect(sentEvents.length).toBe(1);
      expect(sentEvents[0].user).toEqual(jasmine.objectContaining({ email: 'test@example.com' }));
    });
  });
});
