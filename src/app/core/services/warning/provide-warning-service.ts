import { Provider } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { WarningLazyService } from './warning-lazy.service';
import { WarningService } from './warning.service';
import { WarningWebService } from './warning-web.service';

/**
 * Den ekte varseltjenesten brukes bare på native, og lastes da først når noe trenger den.
 * På web får appen en tjeneste som ikke gjør noe, så verken koden eller regiondataene lastes ned.
 */
export function provideWarningService(): Provider {
  return {
    provide: WarningService,
    useClass: Capacitor.isNativePlatform() ? WarningLazyService : WarningWebService,
  };
}
