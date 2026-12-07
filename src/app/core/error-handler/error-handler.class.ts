import { ErrorHandler, Injectable, inject } from '@angular/core';
import { LoggingService } from '../../modules/shared/services/logging/logging.service';

@Injectable()
export class AppErrorHandler implements ErrorHandler {
  private loggingService = inject(LoggingService);

  // Ikke kast feilen videre: da fanger Sentrys globale handlere den en gang til, og kopien blir
  // enten stille avvist eller forkastet av Dedupe (event_processor). Feil utenfor Angular fanges
  // fortsatt av Sentrys egne globale handlere.
  handleError(error: unknown) {
    // LoggingService skriver også feilen til konsollen, siden den ikke kastes videre.
    this.loggingService.unhandledError(error, 'UnhandledException', 'Unhandled exception occurred in app.');
  }
}
