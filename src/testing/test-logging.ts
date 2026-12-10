/* eslint-disable @typescript-eslint/no-unused-vars */
/* eslint-disable @typescript-eslint/no-empty-function */
import { Injectable, makeEnvironmentProviders } from '@angular/core';
import { AppMode } from 'src/app/modules/common-core/models';
import { LogLevel } from 'src/app/modules/shared/services/logging/log-level.model';
import { LoggingService } from 'src/app/modules/shared/services/logging/logging.service';

@Injectable({
  providedIn: 'root',
})
export class TestLoggingService implements LoggingService {
  configureLogging(appMode: AppMode) {}
  setUser(observerId: number | undefined) {}
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  error(error: Error, tag?: string, message?: string, ...optionalParams: any[]) {}
  unhandledError(error: unknown, tag?: string, message?: string) {}
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  debug(message: string, tag?: string, ...optionalParams: any[]) {}
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  log(message?: string, error?: Error, level?: LogLevel, tag?: string, ...optionalParams: any[]) {}
}

export const provideTestLogger = () => {
  return makeEnvironmentProviders([{ provide: LoggingService, useClass: TestLoggingService }]);
};
