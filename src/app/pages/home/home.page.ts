import { AsyncPipe } from '@angular/common';
import {
  AfterViewChecked,
  Component,
  Injector,
  OnDestroy,
  OnInit,
  inject,
  signal,
  viewChild,
  DOCUMENT,
  ChangeDetectionStrategy,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Capacitor } from '@capacitor/core';
import {
  AlertController,
  IonButtons,
  IonContent,
  IonIcon,
  IonMenu,
  IonMenuButton,
  IonSplitPane,
  ToastController,
  IonItem,
  IonToggle,
  ToggleCustomEvent,
} from '@ionic/angular';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { Feature, Point } from 'geojson';
import L from 'leaflet';
import 'leaflet.markercluster';
import { combineLatest, firstValueFrom, Observable, race, Subject, scan, BehaviorSubject, of } from 'rxjs';
import {
  catchError,
  concatMap,
  debounceTime,
  distinctUntilChanged,
  exhaustMap,
  filter,
  map,
  startWith,
  switchMap,
  takeUntil,
  tap,
  timeout,
  withLatestFrom,
} from 'rxjs/operators';
import { Immutable } from 'src/app/core/models/immutable';
import { SearchCriteria } from 'src/app/core/models/search-criteria';
import { SearchCriteriaService } from 'src/app/core/services/search-criteria/search-criteria.service';
import { SearchService } from 'src/app/modules/common-regobs-api';
import {
  AtAGlanceViewModel,
  PositionDto,
  SearchCriteriaRequestDto,
  WithinExtentCriteriaDto,
} from 'src/app/modules/common-regobs-api/models';
import { MapCenterInfoComponent } from 'src/app/modules/map/components/map-center-info/map-center-info.component';
import { MapService } from 'src/app/modules/map/services/map/map.service';
import { LogLevel } from 'src/app/modules/shared/services/logging/log-level.model';
import { UpdateObservationsService } from 'src/app/modules/side-menu/components/update-observations/update-observations.service';
import { MapItemBarComponent } from '../../components/map-item-bar/map-item-bar.component';
import { RouterPage } from '../../core/helpers/routed-page';
import { isNoResponseError } from '../../core/helpers/http-error-response-helper';
import { FullscreenService } from '../../core/services/fullscreen/fullscreen.service';
import { UserSettingService } from '../../core/services/user-setting/user-setting.service';
import { MapComponent } from '../../modules/map/components/map/map.component';
import { LoggingService } from '../../modules/shared/services/logging/logging.service';
import { TabsService, TABS } from '../tabs/tabs.service';
import { RegObsGeoJson } from './geojson';
import { RegObsMarkerClusterLayer } from './markerCluster.layer';
import { OfflineMapService } from 'src/app/core/services/offline-map/offline-map.service';
import { HeaderComponent } from '../../modules/shared/components/header/header.component';
import { MapCenterInfoComponent as MapCenterInfoComponent_1 } from '../../modules/map/components/map-center-info/map-center-info.component';
import { GeoFabComponent } from '../../modules/shared/components/geo-fab/geo-fab.component';
import { AddMenuComponent } from '../../modules/shared/components/add-menu/add-menu.component';
import { DataLoadComponent } from '../../modules/data-load/components/data-load/data-load.component';
import { FilterMenuComponent } from 'src/app/modules/side-menu/components/filter-menu/filter-menu.component';
import { settings } from 'src/settings';
import { MapItem } from 'src/app/core/models/map-item.model';
import { drawAvalancheRegionOutlines } from 'src/app/modules/map/services/avalanche-region-outlines/draw-avalanche-region-outlines';

const DEBUG_TAG = 'HomePage';

function withinExtentCriteriaToBounds(extent: WithinExtentCriteriaDto): L.LatLngBounds {
  if (extent.TopLeft == null || extent.BottomRight == null) {
    throw new Error('Invalid extent, TopLeft and BottomRight must be specified');
  }
  const topLeft = positionDtoToLatLng(extent.TopLeft);
  const bottomRight = positionDtoToLatLng(extent.BottomRight);
  return new L.LatLngBounds(topLeft, bottomRight);
}

function positionDtoToLatLng(position: PositionDto): L.LatLng {
  return new L.LatLng(position.Latitude || 0, position.Longitude || 0);
}

@Component({
  selector: 'app-home',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: 'home.page.html',
  styleUrls: ['home.page.scss'],
  imports: [
    AddMenuComponent,
    AsyncPipe,
    DataLoadComponent,
    FilterMenuComponent,
    GeoFabComponent,
    HeaderComponent,
    IonButtons,
    IonContent,
    IonIcon,
    IonItem,
    IonMenu,
    IonMenuButton,
    IonSplitPane,
    IonToggle,
    MapCenterInfoComponent_1,
    MapComponent,
    MapItemBarComponent,
    TranslatePipe,
  ],
})
export class HomePage extends RouterPage implements OnInit, AfterViewChecked, OnDestroy {
  private searchService = inject(SearchService);
  private updateObservationsService = inject(UpdateObservationsService);
  private tabsService = inject(TabsService);
  private fullscreenService = inject(FullscreenService);
  userSettingService = inject(UserSettingService);
  private searchCriteriaService = inject(SearchCriteriaService);
  private loggingService = inject(LoggingService);
  private mapService = inject(MapService);
  private toastService = inject(ToastController);
  private alertService = inject(AlertController);
  private translateService = inject(TranslateService);
  private offlineMapService = inject(OfflineMapService);
  private document = inject<Document>(DOCUMENT);
  private injector = inject(Injector);

  readonly mapItemBar = viewChild.required(MapItemBarComponent);
  readonly mapComponent = viewChild.required(MapComponent);
  private map?: L.Map;
  private markerLayer?: RegObsMarkerClusterLayer;
  private geoCoachMarksClosedSubject = new Subject<void>();

  spinnerLabel = 'DATA_LOAD.SPINNER_FETCH_OBSERVATIONS';
  fullscreen$?: Observable<boolean>;
  showGeoSelectInfo = signal(false);
  showObservations$: Observable<boolean>; // Show observations when this is true
  private lastFetched: Date | null = null;
  private lastSearchBounds: L.LatLngBounds | null = null;
  private shouldSearchResultUpdateOnEnter?: boolean;

  private isFetchingObservations = new BehaviorSubject(false);
  isFetchingObservations$: Observable<boolean>;

  private showErrorToast = new Subject<boolean>();
  private errorToast: HTMLIonToastElement | null = null; // Shows error message if observation search fail

  readonly mapCenter = viewChild(MapCenterInfoComponent);
  private mapCenterInfoHeight = new Subject<number>();
  activateFollowModeInMapOnStartup = Capacitor.isNativePlatform();
  private refreshRequested$ = new Observable<unknown>();
  clickedRegistration = signal<MapItem | null>(null);

  constructor() {
    const router = inject(Router);
    const route = inject(ActivatedRoute);

    super(router, route);

    // Update global css property containing info box height when height changes.
    // This is used to position map scale above map center info box.
    this.mapCenterInfoHeight
      .pipe(distinctUntilChanged(), debounceTime(500), takeUntil(this.ngUnsubscribe))
      .subscribe((newInfoBoxHeight) => {
        this.document.documentElement.style.setProperty('--map-center-info-height', `${newInfoBoxHeight}px`);
      });

    this.tabsService.selectedTab$.pipe(filter((tab) => tab === TABS.HOME)).subscribe(() => {
      this.errorToast?.dismiss(); // Hide error message when we arrive at this page
      this.updateObservationsService.setLastFetched(this.lastFetched);
    });

    this.userSettingService.appMode$.subscribe(() => (this.shouldSearchResultUpdateOnEnter = true));
    this.isFetchingObservations$ = this.isFetchingObservations.asObservable();
    this.showObservations$ = this.userSettingService.showObservations$;

    this.refreshRequested$ = this.updateObservationsService.refreshRequested$.pipe(
      withLatestFrom(this.tabsService.selectedTab$),
      filter(([, tab]) => {
        if (tab === TABS.HOME) {
          this.loggingService.debug('Search manually triggered', DEBUG_TAG);
          return true;
        } else {
          this.loggingService.debug('Ignored manually triggered search because page is not active', DEBUG_TAG);
          return false;
        }
      })
    );

    this.warnAboutOutdatedMapPackages();
    this.initSearch();
  }

  async saveShowObservation(value: ToggleCustomEvent) {
    const userSettings = await firstValueFrom(this.userSettingService.userSetting$);
    userSettings.showObservations = value.detail.checked;
    this.userSettingService.saveUserSettings(userSettings);
  }

  private async initSearch() {
    this.loggingService.debug('initSearch...', DEBUG_TAG);

    const criteria$ = await this.createSearchCriteria$();
    const criteriaWhenOnHomePageOnlyAndShowObservationsIsTrue$ = combineLatest([
      criteria$,
      this.tabsService.selectedTab$,
      this.showObservations$,
    ]).pipe(
      filter(([, tab, showObservations]) => tab === TABS.HOME && showObservations === true),
      map(([criteria]) => criteria)
    );

    this.showErrorToast
      .pipe(
        takeUntil(this.ngUnsubscribe),
        debounceTime(100),
        concatMap((showToast) => {
          // Use concatMap to always let the last call complete before calling again
          if (showToast) {
            return this.showSearchErrorToast();
          }
          return this.hideErrorToast();
        })
      )
      .subscribe();

    this.createRegistrations$(criteriaWhenOnHomePageOnlyAndShowObservationsIsTrue$)
      .pipe(takeUntil(this.ngUnsubscribe))
      .subscribe((registrations) => {
        this.redrawObservationMarkers(registrations);
      });
  }

  private createRegistrations$(searchCriteria$: Observable<SearchCriteria>): Observable<AtAGlanceViewModel[]> {
    return combineLatest([searchCriteria$, this.refreshRequested$.pipe(startWith(true))]).pipe(
      map(([searchCriteria]) => searchCriteria as SearchCriteriaRequestDto),
      // We are fetching new data, so set isFetching to true
      tap(() => this.isFetchingObservations.next(true)),

      switchMap((criteria: SearchCriteriaRequestDto) =>
        this.searchService.SearchAtAGlance(criteria).pipe(
          timeout(120000),

          // Successfull search handling
          tap(() => this.showErrorToast.next(false)),
          tap(() => (this.lastFetched = new Date())),

          // Error handling
          catchError((err) => {
            // Brukeren får en feilmelding, og vi søker på nytt ved neste panorering eller zoom. En request som ikke
            // nådde serveren (f.eks. uten nett) er da forventet og logges bare som info.
            const level = isNoResponseError(err) ? LogLevel.Info : LogLevel.Warning;
            this.loggingService.log('Error in search', err, level, DEBUG_TAG);
            this.lastFetched = null;
            this.rememberExtent(null); // To trigger new search on next pan or zoom
            this.showErrorToast.next(true);
            return of([]);
          })
        )
      ),

      tap(() => this.isFetchingObservations.next(false)),
      tap(() => this.updateObservationsService.setLastFetched(this.lastFetched))
    );
  }

  private async showSearchErrorToast() {
    if (this.errorToast != null) {
      // Error toast already visible
      return;
    }

    const translations = await firstValueFrom(
      this.translateService.get([
        'HOME_PAGE.OBSERVATIONS_SEARCH_ERROR.MESSAGE',
        'HOME_PAGE.OBSERVATIONS_SEARCH_ERROR.BUTTON',
      ])
    );
    this.errorToast = await this.toastService.create({
      message: translations['HOME_PAGE.OBSERVATIONS_SEARCH_ERROR.MESSAGE'],
      position: 'bottom',
      cssClass: 'toast',
      buttons: [
        {
          text: translations['HOME_PAGE.OBSERVATIONS_SEARCH_ERROR.BUTTON'],
          role: 'cancel',
        },
      ],
    });
    this.errorToast.onDidDismiss().then(() => {
      this.errorToast = null;
    });
    await this.errorToast.present();
  }

  private async hideErrorToast() {
    if (this.errorToast) {
      await this.errorToast.dismiss();
      this.errorToast = null;
    }
  }

  private isErrorToastVisible(): boolean {
    return this.errorToast != null;
  }

  ngAfterViewChecked(): void {
    this.updateInfoBoxHeight();
  }

  ngOnInit() {
    this.fullscreen$ = this.fullscreenService.isFullscreen$;
    this.checkForFirstStartup();

    this.showObservations$.subscribe((showObservations) => {
      if (!showObservations) {
        this.markerLayer?.clearLayers(); // Hide observations in map
      }
    });
  }

  ionViewWillEnter() {
    this.clickedRegistration.set(null); // lukker atglance kort når vi kommer inn på siden
  }

  checkIfShouldSearchCriteriaUpdateOnEnter() {
    if (this.shouldSearchResultUpdateOnEnter) {
      this.updateObservationsService.requestRefresh();
      this.shouldSearchResultUpdateOnEnter = false;
    }
  }

  checkForFirstStartup() {
    this.userSettingService.userSetting$
      .pipe(
        map((us) => us.showGeoSelectInfo),
        distinctUntilChanged(),
        takeUntil(race(this.ngUnsubscribe, this.geoCoachMarksClosedSubject))
      )
      .subscribe((showGeoSelectInfo) => {
        this.showGeoSelectInfo.set(showGeoSelectInfo);
        if (!showGeoSelectInfo) {
          this.geoCoachMarksClosedSubject.next();
          this.geoCoachMarksClosedSubject.complete();
          this.mapComponent().componentIsActive(true);
        }
      });
  }

  async onMapReady(leafletMap: L.Map) {
    this.map = leafletMap;
    drawAvalancheRegionOutlines(leafletMap, this.searchCriteriaService.criteria, this.injector);

    // Hvis applikasjonen har startet opp uten kartutsnitt i url, sett bounds til hele norge (inkl. svalbard),
    // men bare hvis vi ikke har på GPS-sporing (som vi gjør i appen)
    const followMode = await firstValueFrom(this.mapService.followMode$);
    if (!this.mapService.hadStartupMapView && !followMode) {
      const bounds = L.latLngBounds([settings.map.startupBounds.topLeft, settings.map.startupBounds.bottomRight]);
      leafletMap.fitBounds(bounds, { animate: false, noMoveStart: true });
    }

    this.map.on('click', () => {
      this.clickedRegistration.set(null); // click outside marker will deselect any marker so hide ataglance
    });
  }

  private async createSearchCriteria$(): Promise<Observable<Immutable<SearchCriteriaRequestDto>>> {
    const startTime = performance.now();
    await firstValueFrom(this.mapService.relevantMapChangeWithInitialView$);
    this.loggingService.debug(
      `Waited ${performance.now() - startTime} ms for initial map extent to search for observations`,
      DEBUG_TAG
    );
    type PrevAndCurrCritera = [Immutable<SearchCriteriaRequestDto>, Immutable<SearchCriteriaRequestDto>];
    const scanSeed: PrevAndCurrCritera = [{}, {}];
    const searchCriteriaWithLargerExtent = this.searchCriteriaService.searchCriteria$.pipe(
      //get current search criteria together with previous criteria, so we can check what's changed
      // TODO: Denne er grusom å forstå og å type riktig, bør vel få skrevet om dette til noe annet etter hvert..
      scan(
        (previousCriterias: PrevAndCurrCritera, current: Immutable<SearchCriteriaRequestDto>) =>
          [previousCriterias[1], current] as PrevAndCurrCritera,
        scanSeed
      ),
      filter(([prev, current]: [Immutable<SearchCriteriaRequestDto>, Immutable<SearchCriteriaRequestDto>]) => {
        // Two geographical properties on search criteria can be used to specify search extent:
        // SelectedRegions and Extent. We need to check if both of them has changed to see if we should send a new
        // AtAGlance request

        // This will prevent zoom in to trigger new search if the new extent is inside the previous extent
        let currentBounds;
        if (current.Extent) {
          currentBounds = withinExtentCriteriaToBounds(current.Extent);
          if (!prev || this.isErrorToastVisible()) {
            this.loggingService.debug('First search critera request, so need to fetch observations', DEBUG_TAG);
            return this.rememberExtent(currentBounds);
          }
        } else {
          currentBounds = L.latLngBounds([-90, -180], [90, 180]);
        }
        const previousCriteriaWithoutExtent = { ...prev, Extent: null };
        const currentCriteriaWithoutExtent = { ...current, Extent: null };
        if (JSON.stringify(previousCriteriaWithoutExtent) === JSON.stringify(currentCriteriaWithoutExtent)) {
          if (!current.Extent) {
            this.loggingService.debug(
              'No change in criteria and no extent, no need to fetch observations again',
              DEBUG_TAG
            );
            return false;
          }

          //only extent is changed in criteria
          if (this.lastSearchBounds?.contains(currentBounds)) {
            this.loggingService.debug('Extent inside previous extent, no need to fetch observations again', DEBUG_TAG);
            return false; //will stop this criteria change to propagate when we zoom in
          } else if (this.lastSearchBounds?.equals(currentBounds)) {
            this.loggingService.debug('Extent equals previous extent, no need to fetch observations again', DEBUG_TAG);
            return false; //will stop this criteria change to propagate when we zoom in
          } else {
            this.loggingService.debug('Extent outside previous extent, need to fetch observations again', DEBUG_TAG);
            return this.rememberExtent(currentBounds);
          }
        } else {
          this.loggingService.debug('Other criteria than extent changed, need to fetch observations', DEBUG_TAG);
          return this.rememberExtent(currentBounds);
        }
      }),
      map(([, current]) => current),
      map((criteria) => ({ ...criteria, NumberOfRecords: 100000 }))
    );
    return searchCriteriaWithLargerExtent;
  }

  private rememberExtent(bounds: L.LatLngBounds | null): boolean {
    this.lastSearchBounds = bounds;
    return true;
  }

  async onEnter() {
    this.checkIfShouldSearchCriteriaUpdateOnEnter();
    this.loggingService.debug('Home page onEnter, so activate map updates and GeoLocation', DEBUG_TAG);
    this.mapComponent().componentIsActive(true);
    this.updateInfoBoxHeight();
  }

  onLeave() {
    this.loggingService.debug('Home page onLeave. Disable map updates and GeoLocation', DEBUG_TAG);
    this.mapComponent().componentIsActive(false);

    // As we leave the page, map center info is not visible any more, reset height
    this.mapCenterInfoHeight.next(0);
  }

  // async ionViewDidEnter() {
  // Use tab page workaround from:
  // https://github.com/ionic-team/ionic/issues/15260
  // }

  // ionViewWillLeave() {
  //   this.loggingService.debug(`Home page ionViewWillLeave. Disable map updates and GeoLocation.`, DEBUG_TAG);
  //   this.mapComponent.stopGeoPositionUpdates();
  // }

  private redrawObservationMarkers(registrations: AtAGlanceViewModel[]) {
    const startTime = performance.now();

    if (!this.markerLayer) {
      this.markerLayer = this.createMarkerLayer();
    }
    const newMarkers = registrations
      .filter((reg) => !!reg.Longitude)
      .map((reg) => {
        const pointObject = this.createPointObject(reg);
        const latLng = L.latLng(reg.Latitude || 0, reg.Longitude || 0);
        const geoJson = L.geoJSON(pointObject, {
          pointToLayer: () => RegObsGeoJson.pointToLayer(pointObject, latLng),
        });
        return geoJson;
      });
    this.markerLayer.clearLayers();
    this.markerLayer.addLayers(newMarkers);
    this.loggingService.debug(
      `redrawObservationMarkers(): ${registrations.length} markers drawn in ${performance.now() - startTime} ms`,
      DEBUG_TAG
    );
  }

  private createMarkerLayer(): RegObsMarkerClusterLayer {
    if (this.map == null) {
      throw new Error('Map must be initialized first');
    }

    const markerLayer = new RegObsMarkerClusterLayer(this.map);
    markerLayer.on('click', (e: L.LeafletMouseEvent) => {
      const layer: L.MarkerCluster = e.propagatedFrom;
      const registration: AtAGlanceViewModel = layer.feature?.properties;
      this.clickedRegistration.set(registration);
    });
    this.map.addLayer(markerLayer);
    return markerLayer;
  }

  private createPointObject(registration: AtAGlanceViewModel): Feature<Point, AtAGlanceViewModel> {
    const result = {
      geometry: {
        type: 'Point',
        coordinates: [registration.Longitude, registration.Latitude],
      } as GeoJSON.Point,
      type: 'Feature',
      properties: registration,
      id: registration.RegId,
    } as Feature<Point, AtAGlanceViewModel>;
    return result;
  }

  private updateInfoBoxHeight() {
    const mapCenterElement = this.mapCenter()?.nativeElement;
    if (mapCenterElement) {
      const height = mapCenterElement.offsetHeight;
      this.mapCenterInfoHeight.next(height);
    } else {
      this.mapCenterInfoHeight.next(0);
    }
  }

  private async createOutdatedMapPackagesAlert() {
    const translations = await firstValueFrom(
      this.translateService.get([
        'OFFLINE_MAP.OUTDATED_PACKAGES.HEADER',
        'OFFLINE_MAP.OUTDATED_PACKAGES.MESSAGE',
        'OFFLINE_MAP.OUTDATED_PACKAGES.SUPPRESS',
        'ALERT.OK',
      ])
    );
    const toast = await this.alertService.create({
      cssClass: 'multiline-alert-checkbox', // in global.scss
      header: translations['OFFLINE_MAP.OUTDATED_PACKAGES.HEADER'],
      message: translations['OFFLINE_MAP.OUTDATED_PACKAGES.MESSAGE'],
      backdropDismiss: false,
      inputs: [
        {
          type: 'checkbox',
          label: translations['OFFLINE_MAP.OUTDATED_PACKAGES.SUPPRESS'],
          value: 'suppress',
        },
      ],
      buttons: [
        {
          text: translations['ALERT.OK'],
          role: 'confirm',
        },
      ],
    });
    await toast.present();
    const result = await toast.onDidDismiss();
    if (result.data.values.includes('suppress')) {
      const oneMonthAhead = new Date();
      oneMonthAhead.setDate(oneMonthAhead.getDate() + 30);
      const currentSettings = await firstValueFrom(this.userSettingService.userSetting$);
      this.userSettingService.saveUserSettings({
        ...currentSettings,
        suppressOfflineMapUpdateNotificationUntil: oneMonthAhead.toISOString(),
      });
    }
  }

  private async warnAboutOutdatedMapPackages() {
    if (Capacitor.isNativePlatform()) {
      // Vis advarsel om utdaterte kartpakker hvis aktuelt
      combineLatest([
        this.userSettingService.offlineMapUpdateNotificationNotSuppressed$,
        this.offlineMapService.hasOutdatedPackages$,
        this.userSettingService.userSetting$,
      ])
        .pipe(
          filter(
            ([notificationNotSuppressed, hasOutdatedPackages, userSetting]) =>
              notificationNotSuppressed &&
              hasOutdatedPackages &&
              !userSetting.showGeoSelectInfo && // Ikke vis mens bruker ser på coachmarks
              userSetting.completedStartWizard
          ),
          // exhaustMap ignores other values until the promise completes,
          exhaustMap(() => this.createOutdatedMapPackagesAlert())
        )
        .subscribe();
    }
  }
}
