import { Injectable, inject } from '@angular/core';
import { AppMode } from 'src/app/modules/common-core/models';
import * as Sentry from '@sentry/angular';
import * as SentryCapacitor from '@sentry/capacitor';
import { Capacitor } from '@capacitor/core';
import version from '../../../../../environments/version.json';
import { settings } from '../../../../../settings';
import { environment } from '../../../../../environments/environment';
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

const sentryEnvironments: Record<AppMode, string> = {
  [AppMode.Prod]: 'regObs',
  [AppMode.Demo]: 'demo regObs',
  [AppMode.Test]: 'test regObs',
};

/**
 * LoggingService for produksjonsbygg (se app.providers.ts). Utviklingsbygg bruker ConsoleLoggingService.
 *
 * Logging går til tre steder:
 *
 * - **Sentry i JavaScript (`@sentry/angular`)**: Feil på error-nivå blir hendelser i Sentry. Meldinger på
 *   info-, warning- og error-nivå blir breadcrumbs som følger med neste hendelse. HTTP-feil gjøres om til
 *   lesbare hendelser, og status 0 (uten nett) blir bare en warning-breadcrumb.
 *
 * - **Native Sentry på iOS og Android (`@sentry/capacitor`)**: `SentryCapacitor.init(options, Sentry.init)`
 *   starter både JavaScript-SDK-et og det native SDK-et med samme DSN, release og miljø. Det native SDK-et
 *   rapporterer krasj i native kode, som JavaScript ikke ser. Bruker, breadcrumbs og tags synkroniseres til
 *   det native SDK-et, så de følger med native krasj. På web starter bare JavaScript-SDK-et. Krasj før
 *   `configureLogging` er kalt, rapporteres ikke, siden @sentry/capacitor startes fra JavaScript.
 *
 * - **FileLoggingService**: Alt, også debug, logges til fil på telefonen, slik at brukeren kan sende loggen
 *   på e-post fra appen. På web skrives det ikke til fil.
 *
 * Sentry sender bare hendelser i produksjonsbygg (`enabled: environment.production`).
 * Feil som ingen fanger, kommer via AppErrorHandler til `unhandledError`, eller fanges av Sentrys egne
 * globale handlere hvis de skjer utenfor Angular.
 */
@Injectable({
  providedIn: 'root',
})
export class SentryService implements LoggingService {
  private fileLoggingService = inject(FileLoggingService);
  private sentryInitialized = false;
  private sentryEnvironment: string | undefined;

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

  protected sentryInit(options: SentryCapacitor.CapacitorOptions): void {
    SentryCapacitor.init(options, Sentry.init);
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  error(error: Error, tag?: string, message?: string, optionalParams?: { [key: string]: any }) {
    this.log(message, error, LogLevel.Error, tag, optionalParams);
  }

  unhandledError(error: unknown, tag?: string, message?: string) {
    this.logAndCapture(message, error, LogLevel.Error, tag, undefined, false);
    // AppErrorHandler kaster ikke feilen videre, så vi skriver den til konsollen selv, slik Angular og Sentry sin
    // egen ErrorHandler gjør. Ellers vises den ingen steder i produksjon, og feil før Sentry er startet forsvinner.
    // ConsoleLoggingService skriver den selv i utvikling.
    // eslint-disable-next-line no-console
    console.error(error);
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  debug(message: string, tag?: string, optionalParams?: { [key: string]: any }) {
    this.log(message, null, LogLevel.Debug, tag, optionalParams);
  }

  configureLogging(appMode: AppMode) {
    // configureLogging kalles både ved oppstart og hver gang appMode endres. Sentry (og det native SDK-et
    // på iOS og Android) initialiseres bare første gang. Senere bytter vi bare miljøet som en event processor
    // på JavaScript-klienten setter på hendelsene. Native krasj får miljøet fra oppstart, og får nytt miljø
    // neste gang appen starter.
    this.sentryEnvironment = sentryEnvironments[appMode];
    if (this.sentryInitialized) {
      return;
    }

    this.sentryInit({
      dsn: environment.production ? settings.sentryDsn : undefined,
      environment: this.sentryEnvironment,
      enabled: environment.production,
      release: this.getReleaseWithPlatform(),
      dist: version.revision,
      // Capacitor-SDK-et legger til BrowserApiErrors, som @sentry/angular ellers lar være.
      // Den ville fanget feil i Angular en gang til ved siden av AppErrorHandler.
      integrations: (defaults) => defaults.filter((integration) => integration.name !== 'BrowserApiErrors'),
    });
    Sentry.getClient()?.addEventProcessor((event) => ({ ...event, environment: this.sentryEnvironment }));
    this.sentryInitialized = true;
  }

  setUser(observerId: number | undefined) {
    // Vi sender bare observatør-ID-en, ikke e-post eller annen persondata. Fjern brukeren ved utlogging,
    // ellers følger forrige observatør med på hendelser og native krasj.
    Sentry.setUser(observerId != null ? { id: String(observerId) } : null);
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
    // HTTP-feil på warning- eller error-nivå får egen behandling under
    const http =
      error instanceof HttpErrorResponse && (level == LogLevel.Warning || level == LogLevel.Error)
        ? getHttpErrorResponseMessageAndCode(error)
        : undefined;

    // Status 0 betyr som regel at brukeren er uten nett, noe som er normalt ute i felt.
    // Vi lagrer det som én warning-breadcrumb i stedet for å lage en egen hendelse i Sentry,
    // og uten en breadcrumb på error-nivå i tillegg.
    if (error instanceof HttpErrorResponse && http?.code === RegistrationDraftErrorCode.NoNetworkOrTimedOut) {
      this.sentryAddBreadcrumb({
        category: tag,
        message: message ? `${message}: ${http.message}` : http.message,
        level: 'warning',
        data: { ...optionalParams, status: error.status, statusText: error.statusText, url: error.url },
      });
      return;
    }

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
    if (error instanceof HttpErrorResponse && http) {
      // Angular HttpErrorResponses are not instance of Error and are just logged as
      // "Object captured as exception with keys: error, headers, message, name, ok" in Sentry.
      // See https://github.com/getsentry/sentry-javascript/issues/2292.
      // Here we turn the HttpErrorResponse into useful info for Sentry.
      const extra = {
        status: error.status,
        statusText: error.statusText,
        error: error.error,
        message: error.message,
        url: error.url,
      };

      const context: CaptureContext = { level, extra };

      // If the HttpErrorResponse contains an actual Error object, use captureException for better stack traces
      if (error.error instanceof Error) {
        this.captureException(error.error, context, handled);
      } else if (handled) {
        this.sentryCaptureMessage(http.message, context);
      } else {
        // En melding kan ikke ha mechanism, så en uhåndtert feil sendes som exception med samme tekst.
        this.captureException(http.message, context, handled);
      }
    } else if ((error || !handled) && level === LogLevel.Error) {
      // En uhåndtert feil sendes også når verdien som ble kastet er falsy (0, '', null, undefined),
      // siden AppErrorHandler ikke kaster den videre og ingen andre fanger den.
      // Assume instance of error, we can add additional if checks if we see that we more custom error objects are
      // thrown and we are getting more "Object captured as exception with keys" events in Sentry
      this.captureException(error, undefined, handled);
    }
  }

  private captureException(exception: unknown, context: CaptureContext | undefined, handled: boolean) {
    this.sentryCaptureException(
      exception,
      handled ? context : { captureContext: context, mechanism: unhandledMechanism }
    );
  }
}
