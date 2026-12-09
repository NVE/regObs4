import { inject, Injectable, Injector } from '@angular/core';
import { defer, firstValueFrom, map, Observable, shareReplay, switchMap } from 'rxjs';
import { GeoHazard } from 'src/app/modules/common-core/models';
import { WARNING_NATIVE_SERVICE_LOADER } from './warning-native-service-loader';
import { WarningService } from './warning.service';

/**
 * Brukes på native. Laster WarningNativeService første gang noe trenger den, og sender kallene videre.
 * Slik blir ikke den ekte tjenesten og regiondataene med i hovedbunten.
 */
@Injectable()
export class WarningLazyService extends WarningService {
  private injector = inject(Injector);
  private load = inject(WARNING_NATIVE_SERVICE_LOADER);

  private native$ = defer(() => this.load()).pipe(
    map((type) => this.injector.get(type)),
    shareReplay(1)
  );

  readonly warningGroupInMapViewObservable$ = this.from((s) => s.warningGroupInMapViewObservable$);
  readonly warningsForCurrentGeoHazardObservable$ = this.from((s) => s.warningsForCurrentGeoHazardObservable$);

  async updateWarnings(cancel?: Promise<void>) {
    return (await this.native()).updateWarnings(cancel);
  }

  async updateWarningsForCurrentGeoHazard(cancel?: Promise<void>) {
    return (await this.native()).updateWarningsForCurrentGeoHazard(cancel);
  }

  getWarningGroupFavouritesObservable() {
    return this.from((s) => s.getWarningGroupFavouritesObservable());
  }

  getIsFavouriteObservable(groupId: string, geoHazard: GeoHazard) {
    return this.from((s) => s.getIsFavouriteObservable(groupId, geoHazard));
  }

  async addToFavourite(groupId: string, geoHazard: GeoHazard) {
    return (await this.native()).addToFavourite(groupId, geoHazard);
  }

  async removeFromFavourite(groupId: string, geoHazard: GeoHazard) {
    return (await this.native()).removeFromFavourite(groupId, geoHazard);
  }

  private native() {
    return firstValueFrom(this.native$);
  }

  private from<T>(select: (service: WarningService) => Observable<T>): Observable<T> {
    return this.native$.pipe(switchMap(select));
  }
}
