import { Injectable, inject } from '@angular/core';
import { IMapView } from './map-view.interface';
import { Observable, combineLatest, BehaviorSubject, Subject, of, concat } from 'rxjs';
import {
  switchMap,
  shareReplay,
  distinctUntilChanged,
  tap,
  map,
  bufferWhen,
  scan,
  skipWhile,
  take,
  filter,
  startWith,
  debounceTime,
  pairwise,
  withLatestFrom,
} from 'rxjs/operators';
import { IMapViewAndArea } from './map-view-and-area.interface';
import { UserSettingService } from '../../../../core/services/user-setting/user-setting.service';
import { LoggingService } from '../../../shared/services/logging/logging.service';
import { fromWorker } from 'observable-webworker';
import { IRegionInViewInput, IRegionInViewOutput } from '../../web-workers/region-in-view-models';
import L from 'leaflet';
import {
  URL_PARAM_NW_LAT,
  URL_PARAM_NW_LON,
  URL_PARAM_SE_LAT,
  URL_PARAM_SE_LON,
} from 'src/app/core/services/search-criteria/url-params';
import { GeoHazard } from 'src/app/modules/common-core/models';

type WithMargin = (ob: L.LatLngBoundsExpression, maxMargin: number) => boolean;

const DEBUG_TAG = 'MapService';

export const createMapView = (nwLat: number, nwLon: number, seLat: number, seLon: number): IMapView => {
  const bounds = L.latLngBounds([nwLat, nwLon], [seLat, seLon]);
  const mapView: IMapView = { bounds, center: bounds.getCenter() };
  return mapView;
};

export const parseMapViewFromSearchParams = (params: URLSearchParams): IMapView | undefined => {
  const nwLat = params.get(URL_PARAM_NW_LAT);
  const nwLon = params.get(URL_PARAM_NW_LON);
  const seLat = params.get(URL_PARAM_SE_LAT);
  const seLon = params.get(URL_PARAM_SE_LON);
  if (nwLat && nwLon && seLat && seLon) {
    const formatedMapView = createMapView(+nwLat, +nwLon, +seLat, +seLon);
    return formatedMapView;
  }
  return;
};

const getSearchParams = () => {
  const url = new URL(document.location.href);
  return url.searchParams;
};

/**
 * Common data and functions for MapComponent.
 * Some functions and data are based on the map on HomePage only
 */
@Injectable({
  providedIn: 'root',
})
export class MapService {
  private userSettingService = inject(UserSettingService);
  private loggingService = inject(LoggingService);

  private _mapViewAndAreaObservable: Observable<IMapViewAndArea>;
  private _followModeSubject: BehaviorSubject<boolean>;
  private _followModeObservable: Observable<boolean>;
  private _showUserLocationSubject: BehaviorSubject<boolean>;
  private _showUserLocationObservable: Observable<boolean>;
  private _centerMapToUserSubject: Subject<void>;
  private _centerMapToUserObservable: Observable<void>;
  private _mapView$: Observable<IMapView | undefined>;
  private _noMapExtentAvailable$: Observable<boolean>;
  private _relevantMapChange$: Observable<IMapView>;

  // Disse to baserer seg på samme variabel og må initialiseres sammen i constructor
  private _mapViewSubject: BehaviorSubject<IMapView | undefined>;
  hadStartupMapView: boolean;

  /**
   * Extent, center and zoom for the map in HomePage
   */
  get mapView$(): Observable<IMapView | undefined> {
    return this._mapView$;
  }

  /**
   * Checks if extent in url is available
   */
  get noMapExtentAvailable$(): Observable<boolean> {
    return this._noMapExtentAvailable$;
  }

  /**
   * Extent, center, zoom and area info for the map in HomePage
   */
  get mapViewAndAreaObservable$(): Observable<IMapViewAndArea> {
    return this._mapViewAndAreaObservable;
  }

  /**
   * Noticeable changes in extent, center and zoom for the map in HomePage
   */
  get relevantMapChange$(): Observable<IMapView> {
    return this._relevantMapChange$;
  }

  /**
   * @return as relevantMapChange$, but starts with current mapView
   */
  get relevantMapChangeWithInitialView$(): Observable<IMapView> {
    return concat(
      this._mapView$.pipe(
        filter((mapView) => mapView != null),
        filter((mapView) => mapView.center != null),
        take(1)
      ),
      this._relevantMapChange$
    );
  }

  get followMode$(): Observable<boolean> {
    return this._followModeObservable;
  }

  get centerMapToUser$(): Observable<void> {
    return this._centerMapToUserObservable;
  }

  get showUserLocation$(): Observable<boolean> {
    return this._showUserLocationObservable;
  }

  set followMode(val: boolean) {
    this._followModeSubject.next(val);
  }

  set showUserLocation(value: boolean) {
    this._showUserLocationSubject.next(value);
  }

  constructor() {
    const startupMapView = parseMapViewFromSearchParams(getSearchParams());
    this.hadStartupMapView = startupMapView != undefined;
    this._mapViewSubject = new BehaviorSubject<IMapView | undefined>(startupMapView);

    this._showUserLocationSubject = new BehaviorSubject<boolean>(true);
    this._showUserLocationObservable = this._showUserLocationSubject.asObservable();
    this._followModeSubject = new BehaviorSubject<boolean>(false);
    this._followModeObservable = this._followModeSubject.asObservable().pipe(distinctUntilChanged(), shareReplay(1));
    this._centerMapToUserSubject = new Subject<void>();
    this._centerMapToUserObservable = this._centerMapToUserSubject.asObservable().pipe(shareReplay(1));
    this._mapView$ = this._mapViewSubject.asObservable().pipe(
      debounceTime(100),
      distinctUntilChanged((prev, curr) => {
        if (prev == null || curr == null) {
          return false;
        }

        if (prev.zoom !== curr.zoom) {
          return false;
        }

        if (prev.center.distanceTo(curr.center) > 10) {
          return false;
        }

        // 5 decimal places = 1.1112 m at equator.
        // See https://wiki.openstreetmap.org/wiki/Precision_of_coordinates
        return (prev.bounds.equals as WithMargin)(curr.bounds, 0.00001);
      }),
      tap((val) => this.loggingService.debug('MapView updated', DEBUG_TAG, val)),
      shareReplay(1)
    );
    this._noMapExtentAvailable$ = this.mapView$.pipe(
      startWith({ bounds: null }), // In case mapService.MapView does not emit on startup
      map((mapView) => mapView?.bounds == null),
      distinctUntilChanged()
    );
    this._relevantMapChange$ = this.getMapViewThatHasRelevantChange();
    this._mapViewAndAreaObservable = this.getMapViewAreaObservable();
  }

  centerMapToUser(): void {
    this.followMode = true;
    this._centerMapToUserSubject.next();
    this.showUserLocation = true;
  }

  private mapViewChangeRequested = new Subject<IMapView>();
  mapViewChangeRequested$ = this.mapViewChangeRequested.asObservable();

  /**
   * Oppdater mapView og si fra til alle kart som eventuelt lytter at kartutsnitt skal endre seg.
   */
  requestMapViewChange(mapView: IMapView) {
    this.updateMapView(mapView);
    this.mapViewChangeRequested.next(mapView);
  }

  /**
   * Oppdater lagret/cachet mapview i denne servicen.
   * Kall til denne påvirker IKKE hva kartutsnittet i kart i appen er (feks på forsiden).
   */
  updateMapView(mapView: IMapView): void {
    if (mapView) {
      this._mapViewSubject.next(mapView);
    }
  }

  private getMapMetersChanged() {
    return this.mapView$.pipe(
      filter((v) => v != null),
      debounceTime(500), // Det må være rolig 500ms før den emiter nyeste verdi
      // As pairWise(), but always emiting first value
      pairwise(),
      map(([prev, next]) => {
        // If coming from list view, center may be null if
        // app started on list view with bounds
        if (!prev?.center) {
          return 9999;
        }
        return prev.center.distanceTo(next.center);
      }),
      scan((acc, val) => acc + val, 0)
    );
  }

  private triggerWhenMetersReached(metersBuffer = 10) {
    return this.getMapMetersChanged().pipe(
      skipWhile((val) => {
        return val < metersBuffer;
      })
    );
  }

  private getMapViewThatHasRelevantChange(metersBuffer = 10) {
    const mapViewWithValue = this.mapView$.pipe(filter((v) => v != null));
    return mapViewWithValue.pipe(
      filter((v) => v != null),
      bufferWhen(() => this.triggerWhenMetersReached(metersBuffer)),
      switchMap((buffer) =>
        // Hvis vi har buffra mapview pga liten endring - fortsett med siste element i lista.
        // Hvs ikke, bruk ferskeste mapview..
        buffer.length > 0 && !!buffer[buffer.length - 1]
          ? of(buffer[buffer.length - 1])
          : mapViewWithValue.pipe(take(1))
      ),
      tap((val) => this.loggingService.debug('MapView has relevant change!', DEBUG_TAG, val)),
      shareReplay(1)
    );
  }

  // Workeren starter bare på native: bare WarningService abonnerer på denne, og den lastes aldri på web.
  // Én worker tar imot alle kartutsnittene, så polygonene den har hentet, gjenbrukes.
  private getMapViewAreaObservable(): Observable<IMapViewAndArea> {
    const requests$ = combineLatest([this.mapView$, this.userSettingService.currentGeoHazard$]).pipe(
      filter((value): value is [IMapView, GeoHazard[]] => value[0] != null),
      map(([mapView, geoHazards], requestId) => ({
        mapView,
        input: {
          requestId,
          bounds: [
            mapView.bounds.getSouthWest().lng, // minx
            mapView.bounds.getSouthWest().lat, // miny
            mapView.bounds.getNorthEast().lng, // maxx
            mapView.bounds.getNorthEast().lat, // maxy
          ],
          center: { lat: mapView.center.lat, lng: mapView.center.lng },
          geoHazards,
        } satisfies IRegionInViewInput,
      })),
      shareReplay({ bufferSize: 1, refCount: true })
    );

    return fromWorker<IRegionInViewInput, IRegionInViewOutput>(
      () =>
        new Worker(new URL('../../web-workers/region-in-view.worker', import.meta.url), {
          type: 'module',
        }),
      requests$.pipe(map((request) => request.input))
    ).pipe(
      withLatestFrom(requests$),
      // Svar på et kartutsnitt som alt er byttet ut, forkastes
      filter(([result, latest]) => result.requestId === latest.input.requestId),
      map(([{ requestId: _requestId, ...result }, latest]) => ({
        ...latest.mapView,
        ...result,
      })),
      tap((val) => this.loggingService.debug('MapViewArea changed', DEBUG_TAG, val)),
      shareReplay(1)
    );
  }
}
