import { InjectionToken, Type } from '@angular/core';
import { WarningService } from './warning.service';

/**
 * Laster den ekte varseltjenesten. Den importeres bare dynamisk, så den og regiondataene den har med seg
 * havner i en egen chunk som web aldri laster ned.
 */
export const WARNING_NATIVE_SERVICE_LOADER = new InjectionToken<() => Promise<Type<WarningService>>>(
  'WARNING_NATIVE_SERVICE_LOADER',
  {
    providedIn: 'root',
    factory: () => () => import('./warning-native.service').then((m) => m.WarningNativeService),
  }
);
