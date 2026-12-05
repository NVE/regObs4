import { LogLevel } from './log-level.model';
import { AppMode } from '../../../common-core/models';
import { LoggedInUser } from '../../../login/models/logged-in-user.model';

export abstract class LoggingService {
  abstract configureLogging(appMode: AppMode): void;
  abstract setUser(user: LoggedInUser): void;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  abstract error(error: unknown, tag?: string, message?: string, optionalParams?: { [key: string]: any }): void;
  /**
   * Logger en feil som ingen i appen fanget, og som derfor havnet i den globale Angular ErrorHandler
   * (AppErrorHandler). Den skal ikke brukes andre steder: feil appen fanger selv, logges med `error`.
   *
   * Forskjellen fra `error` er at Sentry markerer feilen som uhåndtert (`handled: false`), slik Sentrys
   * egen Angular ErrorHandler gjør. Da kan vi skille krasj og ukjente feil fra feil appen allerede tar
   * hånd om, både i lista over issues og i varsler.
   *
   * Før #1065 kastet AppErrorHandler feilen videre etter at den var logget som håndtert. Da fanget
   * Sentrys globale handlere den en gang til, og SDK-en forkastet kopien som duplikat. Nå kastes den
   * ikke videre, så dette kallet er den eneste rapporten om feilen.
   */
  abstract unhandledError(error: unknown, tag?: string, message?: string): void;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  abstract debug(message: string, tag?: string, optionalParams?: { [key: string]: any }): void;
  abstract log(
    message?: string,
    error?: unknown,
    level?: LogLevel,
    tag?: string,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    optionalParams?: { [key: string]: any }
  ): void;
}
