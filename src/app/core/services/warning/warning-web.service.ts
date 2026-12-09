import { inject, Injectable } from '@angular/core';
import { of, tap } from 'rxjs';
import { LoggingService } from 'src/app/modules/shared/services/logging/logging.service';
import { WarningGroup } from './warning-group.model';
import { WarningService } from './warning.service';

const DEBUG_TAG = 'WarningService';

/**
 * Web viser ikke varsler i appen (varsler-fanen lenker til Varsom), så her gjør tjenesten ingenting.
 * Da startes heller aldri region-workeren, og regiondataene lastes ikke ned.
 */
@Injectable()
export class WarningWebService extends WarningService {
  private logger = inject(LoggingService);

  readonly warningGroupInMapViewObservable$ = of(null).pipe(
    tap(() => this.logger.debug('warningGroupInMapViewObservable$ subscribed but doing nothing on web', DEBUG_TAG))
  );
  readonly warningsForCurrentGeoHazardObservable$ = of<WarningGroup[]>([]);

  async updateWarnings(): Promise<void> {
    this.logger.debug('updateWarnings called but doing nothing on web', DEBUG_TAG);
  }

  async updateWarningsForCurrentGeoHazard(): Promise<void> {
    this.logger.debug('updateWarningsForCurrentGeoHazard called but doing nothing on web', DEBUG_TAG);
  }

  getWarningGroupFavouritesObservable() {
    return of<WarningGroup[]>([]);
  }

  getIsFavouriteObservable() {
    return of(false);
  }

  async addToFavourite(): Promise<void> {
    this.logger.debug('addToFavourite called but doing nothing on web', DEBUG_TAG);
  }

  async removeFromFavourite(): Promise<void> {
    this.logger.debug('removeFromFavourite called but doing nothing on web', DEBUG_TAG);
  }
}
