import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { GeoHazard } from 'src/app/modules/common-core/models';
import { WarningGroup } from './warning-group.model';
import { IWarningGroupInMapView } from './warninggroup-in-mapview.interface';

/**
 * Varsler slik resten av appen ser dem. Selve implementasjonen (WarningNativeService) og regiondataene den
 * har med seg, lastes bare på native, så denne fila må ikke importere den. Se provideWarningService().
 */
@Injectable()
export abstract class WarningService {
  /** null på web, der vi ikke regner ut hvilke regioner som er i kartet */
  abstract readonly warningGroupInMapViewObservable$: Observable<IWarningGroupInMapView | null>;
  abstract readonly warningsForCurrentGeoHazardObservable$: Observable<WarningGroup[]>;
  abstract updateWarnings(cancel?: Promise<void>): Promise<void>;
  abstract updateWarningsForCurrentGeoHazard(cancel?: Promise<void>): Promise<void>;
  abstract getWarningGroupFavouritesObservable(): Observable<WarningGroup[]>;
  abstract getIsFavouriteObservable(groupId: string, geoHazard: GeoHazard): Observable<boolean>;
  abstract addToFavourite(groupId: string, geoHazard: GeoHazard): Promise<unknown>;
  abstract removeFromFavourite(groupId: string, geoHazard: GeoHazard): Promise<unknown>;
}
