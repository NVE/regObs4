import { Injectable, inject } from '@angular/core';
import { AppMode } from 'src/app/modules/common-core/models';
import * as Sentry from '@sentry/angular';
import * as SentryCapacitor from '@sentry/capacitor';
import { Capacitor } from '@capacitor/core';
import version from '../../../../../environments/version.json';
import { settings } from '../../../../../settings';
import { environment } from '../../../../../environments/environment';
import { LoggedInUser } from '../../../login/models/logged-in-user.model';
import { LoggingService } from './logging.service';
import { LogLevel } from './log-level.model';
import { FileLoggingService } from './file-logging.service';
import { HttpErrorResponse } from '@angular/common/http';
import { getHttpErrorResponseMessageAndCode } from 'src/app/core/helpers/http-error-response-helper';
import { RegistrationDraftErrorCode } from 'src/app/core/services/draft/draft-model';
import type { CaptureContext } from '@sentry/angular';

type CaptureExceptionHint = Parameters<typeof Sentry.captureException>[1];

// Samme mechanism som Sentrys egen Angular ErrorHandler bruker, så feilen vises som uhåndtert i Sentry.
const unhandledMechanism = { type: 'auto.function.angular.error_handler', handled: false };

@Injectable({
  providedIn: 'root',
})
export class SentryService implements LoggingService {
  private fileLoggingService = inject(FileLoggingService);
  private sentryClient: Sentry.BrowserClient | undefined;

  private getReleaseWithPlatform(): string {
    const platform = Capacitor.getPlatform();
    const prefix = platform === 'web' ? 'web' : 'app';
    return `${prefix}@${version.version}`;
  }

  // Protected wrapper methods for easier testing
  protected sentryAddBreadcrumb(breadcrumb: Sentry.Breadcrumb): void {
    Sentry.addBreadcrumb(breadcrumb);
  }

  protected sentryCaptureMessage(message: string, context?: CaptureContext): void {
    Sentry.captureMessage(message, context);
  }

  protected sentryCaptureException(exception: unknown, hint?: CaptureExceptionHint): void {
    Sentry.captureException(exception, hint);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  error(error: Error, tag?: string, message?: string, optionalParams?: { [key: string]: any }) {
    this.log(message, error, LogLevel.Error, tag, optionalParams);
  }

  unhandledError(error: unknown, tag?: string, message?: string) {
    this.logAndCapture(message, error, LogLevel.Error, tag, undefined, false);
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  debug(message: string, tag?: string, optionalParams?: { [key: string]: any }) {
    this.log(message, null, LogLevel.Debug, tag, optionalParams);
  }

  configureLogging(appMode: AppMode) {
    const sentryEnvironment =
      appMode === AppMode.Prod ? 'regObs' : appMode === AppMode.Demo ? 'demo regObs' : 'test regObs';

    // configureLogging kalles både ved oppstart og hver gang appMode endres. Sentry (og det native SDK-et
    // på iOS og Android) initialiseres bare første gang. Senere bytter vi bare miljø på JavaScript-klienten.
    // Native krasj får miljøet fra oppstart, og får nytt miljø neste gang appen starter.
    if (this.sentryClient) {
      this.sentryClient.getOptions().environment = sentryEnvironment;
      return;
    }

    SentryCapacitor.init(
      {
        dsn: environment.production ? settings.sentryDsn : undefined,
        environment: sentryEnvironment,
        enabled: environment.production,
        release: this.getReleaseWithPlatform(),
        dist: version.revision,
        // Capacitor-SDK-et legger til BrowserApiErrors, som @sentry/angular ellers lar være.
        // Den ville fanget feil i Angular en gang til ved siden av AppErrorHandler.
        integrations: (defaults) => defaults.filter((integration) => integration.name !== 'BrowserApiErrors'),
      },
      Sentry.init
    );
    this.sentryClient = Sentry.getClient();
  }

  setUser(user: LoggedInUser) {
    if (user && user.email) {
      Sentry.setUser({ email: user.email });
    }
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  log(message?: string, error?: unknown, level?: LogLevel, tag?: string, optionalParams?: { [key: string]: any }) {
    this.logAndCapture(message, error, level, tag, optionalParams, true);
  }

  private logAndCapture(
    message: string | undefined,
    error: unknown,
    level: LogLevel | undefined,
    tag: string | undefined,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    optionalParams: { [key: string]: any } | undefined,
    handled: boolean
  ) {
    this.fileLoggingService.log(message, error as Error, level, tag, optionalParams);
    if (message && (level === LogLevel.Warning || level === LogLevel.Info || level === LogLevel.Error)) {
      const breadcrumb: Sentry.Breadcrumb = {
        category: tag,
        message,
        level: level as Sentry.SeverityLevel,
      };

      if (optionalParams != null) {
        breadcrumb.data = { ...optionalParams };
      }

      this.sentryAddBreadcrumb(breadcrumb);
    }

    // Handle HttpErrorResponse separately for both Error and Warning levels
    if (error instanceof HttpErrorResponse && (level == LogLevel.Warning || level == LogLevel.Error)) {
      // Angular HttpErrorResponses are not instance of Error and are just logged as
      // "Object captured as exception with keys: error, headers, message, name, ok" in Sentry.
      // See https://github.com/getsentry/sentry-javascript/issues/2292.
      // Here we turn the HttpErrorResponse into useful info for Sentry.
      const { message: errorMessage, code } = getHttpErrorResponseMessageAndCode(error);
      const extra = {
        status: error.status,
        statusText: error.statusText,
        error: error.error,
        message: error.message,
        url: error.url,
      };

      // Status 0 betyr som regel at brukeren er uten nett, noe som er normalt ute i felt.
      // Vi lagrer det som en warning-breadcrumb i stedet for å lage en egen hendelse i Sentry.
      if (code === RegistrationDraftErrorCode.NoNetworkOrTimedOut) {
        this.sentryAddBreadcrumb({
          category: tag,
          message: errorMessage,
          level: 'warning',
          data: { ...optionalParams, status: error.status, statusText: error.statusText, url: error.url },
        });
        return;
      }

      const context: CaptureContext = { level, extra };

      // If the HttpErrorResponse contains an actual Error object, use captureException for better stack traces
      if (error.error instanceof Error) {
        this.sentryCaptureException(
          error.error,
          handled ? context : { captureContext: context, mechanism: unhandledMechanism }
        );
      } else {
        this.sentryCaptureMessage(errorMessage, context);
      }
    } else if (error && level === LogLevel.Error) {
      // Assume instance of error, we can add additional if checks if we see that we more custom error objects are
      // thrown and we are getting more "Object captured as exception with keys" events in Sentry
      if (handled) {
        this.sentryCaptureException(error);
      } else {
        this.sentryCaptureException(error, { mechanism: unhandledMechanism });
      }
    }
  }
}
