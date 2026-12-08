import { DOCUMENT } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import moment from 'moment-timezone';
import { BehaviorSubject, map } from 'rxjs';
import { GeoHazard, LangKey } from 'src/app/modules/common-core/models';
import { SearchCriteriaRequestDto } from 'src/app/modules/common-regobs-api';
import { IMapView } from 'src/app/modules/map/services/map/map-view.interface';
import { createMapView, MapService } from 'src/app/modules/map/services/map/map.service';
import { provideMock } from 'src/testing/provide-mock';
import { provideTestLogger } from 'src/testing/test-logging';
import { UserSetting } from '../../models/user-settings.model';
import { UserSettingService } from '../user-setting/user-setting.service';
import { DEFAULT_USER_SETTINGS } from '../user-setting/user-settings.default';
import { SearchCriteriaOrderBy, SearchCriteriaService } from './search-criteria.service';
import { separatedStringToNumberArray } from './url-params';

// Lager tjenesten med gitte brukerinnstillinger og query-parametere i oppstarts-urlen
const init = ({ userSettings, queryPath }: { userSettings?: Partial<UserSetting>; queryPath?: string } = {}) => {
  const mapView$ = new BehaviorSubject<IMapView | undefined>(undefined);
  const userSetting$ = new BehaviorSubject<UserSetting>({ ...DEFAULT_USER_SETTINGS(LangKey.nb), ...userSettings });
  const updateUserSettings = vi.fn((settings: Partial<UserSetting>) =>
    userSetting$.next({ ...userSetting$.value, ...settings })
  );
  TestBed.configureTestingModule({
    providers: [
      // QueryParamsService leser query-parametere fra DOCUMENT når den opprettes
      { provide: DOCUMENT, useValue: { location: { href: `http://regobs.no/${queryPath ? '?' + queryPath : ''}` } } },
      provideTestLogger(),
      provideMock(UserSettingService, {
        userSetting$,
        updateUserSettings,
        daysBackForCurrentGeoHazard$: userSetting$.pipe(
          map((us) => {
            const gh = us.currentGeoHazard[0];
            return us.observationDaysBack.find((x) => x.geoHazard === gh)?.daysBack || 2;
          })
        ),
        language$: userSetting$.pipe(map((us) => us.language)),
        currentGeoHazard$: userSetting$.pipe(map((us) => us.currentGeoHazard)),
      }),
      provideMock(MapService, { mapView$ }),
      provideMock(ActivatedRoute),
    ],
  });

  return { service: TestBed.inject(SearchCriteriaService), updateUserSettings, mapView$ };
};

// mapView fra MapService har en debounce på 50 ms i tjenesten
const waitForMapViewDebounce = () => vi.advanceTimersByTimeAsync(51);

describe('SearchCriteriaService', () => {
  const orderByTestCases = [
    { apiValue: 'DtChangeTime', urlValue: 'changeTime' },
    { apiValue: 'DtObsTime', urlValue: 'obsTime' },
  ];

  beforeEach(() => {
    vi.useFakeTimers();
    moment.tz.setDefault('Europe/Oslo');
  });

  afterEach(() => {
    moment.tz.setDefault();
  });

  it('initial criteria should use OrderBy: DtChangeTime', () => {
    const { service } = init();
    expect(service.criteria().OrderBy).toBe('DtChangeTime');
  });

  it('filter should contain language and geo hazard', () => {
    const { service, updateUserSettings } = init({ userSettings: { language: LangKey.fr } });
    //check default criteria
    expect(service.criteria().LangKey).toEqual(LangKey.fr);
    expect(service.criteria().SelectedGeoHazards).toEqual([GeoHazard.Snow, GeoHazard.Weather]);

    //verify that criteria changes when we change language and geo hazard
    updateUserSettings({
      language: LangKey.en,
      currentGeoHazard: [GeoHazard.Soil, GeoHazard.Water],
    });
    expect(service.criteria().LangKey).toEqual(LangKey.en);
    expect(service.criteria().SelectedGeoHazards).toEqual([GeoHazard.Soil, GeoHazard.Water, GeoHazard.Weather]);
  });

  it('addRegion should add regions to SelectedRegions', () => {
    const { service } = init();
    service.addRegion(1000);
    expect(service.criteria().SelectedRegions).toEqual([1000]);
    service.addRegion(2000);
    expect(service.criteria().SelectedRegions).toEqual([1000, 2000]);
    // Prøv å legge til samme region flere ganger
    service.addRegion(2000);
    expect(service.criteria().SelectedRegions).toEqual([1000, 2000]);
    service.addRegion(3000);
    expect(service.criteria().SelectedRegions).toEqual([1000, 2000, 3000]);
  });

  it('removeRegion should remove regions from SelectedRegions', () => {
    const { service } = init();
    service.addRegion(1000);
    service.addRegion(2000);
    service.addRegion(3000);
    expect(service.criteria().SelectedRegions).toEqual([1000, 2000, 3000]);
    service.removeRegion(2000);
    expect(service.criteria().SelectedRegions).toEqual([1000, 3000]);
    service.removeRegion(1000);
    expect(service.criteria().SelectedRegions).toEqual([3000]);
    // Prøv å slette samme region to ganger
    service.removeRegion(1000);
    expect(service.criteria().SelectedRegions).toEqual([3000]);
    // Prøv å slette en region som ikke finnes
    service.removeRegion(NaN);
    expect(service.criteria().SelectedRegions).toEqual([3000]);
  });

  it('daysBack from userSettings should be used to set FromDtObsTime', () => {
    vi.setSystemTime(moment.tz('2000-12-24 08:00:00', 'Europe/Oslo').toDate());
    const { service, updateUserSettings } = init({
      userSettings: {
        currentGeoHazard: [GeoHazard.Snow],
        observationDaysBack: [{ geoHazard: GeoHazard.Snow, daysBack: 1 }],
      },
    });
    //check that criteria contains correct from time. Should be 1 days earlier at midnight
    expect(service.criteria().FromDtObsTime).toEqual('2000-12-23T00:00:00.000+01:00');

    // Sjekk at FromDtObsTime endres når daysBack endres
    updateUserSettings({ observationDaysBack: [{ geoHazard: GeoHazard.Snow, daysBack: 14 }] });
    expect(service.criteria().FromDtObsTime).toEqual('2000-12-10T00:00:00.000+01:00');

    // Sjekk at FromDtObsTime bevares når useDaysBack settes til false.
    service.useDaysBack.set(false);
    expect(service.criteria().FromDtObsTime).toEqual('2000-12-10T00:00:00.000+01:00');
  });

  it('nick name filter should work', () => {
    const { service } = init();
    service.nickName.set('Nick');
    //check that current criteria contains expected nick name
    expect(service.criteria().ObserverNickName).toEqual('Nick');
  });

  it('competence filter should set the right criteria', () => {
    const { service } = init({ userSettings: { currentGeoHazard: [GeoHazard.Ice] } });
    service.addCompetence([750, 705]);
    expect(service.criteria().ObserverCompetence).toEqual([750, 705]);
  });

  it('set new observation type should be ok', () => {
    const { service } = init();
    const obsType = { Id: 81, SubTypes: [13] };
    service.setObservationType(obsType);
    //check that current criteria contains expected type
    expect(service.criteria().SelectedRegistrationTypes).toEqual([obsType]);
  });

  it('should be possible to remove a subtype', () => {
    const { service } = init();
    const obsType1 = { Id: 81, SubTypes: [13, 26] };
    const obsType2 = { Id: 81, SubTypes: [26] };
    service.setObservationType(obsType1);
    service.removeObservationType(obsType2);
    //check that criteria contains only obsType2
    expect(service.criteria().SelectedRegistrationTypes).toEqual([{ Id: 81, SubTypes: [13] }]);
  });

  it('det skal gå an å fjerne samme observasjonstype som vi nettopp la til i filteret (ro-2734)', () => {
    const { service } = init();
    const obsType = { Id: 80, SubTypes: [26] };
    service.setObservationType(obsType);
    expect(service.criteria().SelectedRegistrationTypes?.length).toEqual(1);
    service.removeObservationType(obsType);
    expect(service.criteria().SelectedRegistrationTypes).toBeUndefined();
  });

  it('remove observation type with wrong root id, should not change anything', () => {
    const { service } = init();
    const obsType1 = { Id: 81, SubTypes: [13, 26] };
    const obsType2 = { Id: 40, SubTypes: [26] };
    service.setObservationType(obsType1);
    expect(service.criteria().SelectedRegistrationTypes).toEqual([{ Id: 81, SubTypes: [13, 26] }]);
    service.removeObservationType(obsType2);
    expect(service.criteria().SelectedRegistrationTypes).toEqual([{ Id: 81, SubTypes: [13, 26] }]);
  });

  it('remove observation type when criteria empty, should return null', () => {
    const { service } = init();
    const obsType2 = { Id: 40, SubTypes: [26] };
    service.removeObservationType(obsType2);
    expect(service.criteria().SelectedRegistrationTypes).toEqual(undefined);
  });

  orderByTestCases.forEach((test) => {
    it('orderBy filter should work', () => {
      const { service } = init();
      service.orderBy.set(test.apiValue as SearchCriteriaOrderBy);
      //check that current criteria contains expected orderBy
      expect(service.criteria().OrderBy).toEqual(test.apiValue);
    });
  });

  it('should set correct extent criteria based on mapview coordinates', async () => {
    //create mapview with coordinates
    const mv = createMapView(70.7978, 21.4343, 67.5715, 33.1458);
    const { service, mapView$ } = init();
    mapView$.next(mv);

    const extent = {
      BottomRight: Object({ Latitude: 67.5715, Longitude: 33.1458 }),
      TopLeft: Object({ Latitude: 70.7978, Longitude: 21.4343 }),
    };

    await waitForMapViewDebounce();
    expect(service.criteriaWithExtent().Extent).toEqual(extent);
  });

  it('extent on criteria should be controllable using isExtentCriteriaActive', async () => {
    const mv = createMapView(70.7978, 21.4343, 67.5715, 33.1458);
    const { service, mapView$ } = init();
    mapView$.next(mv);

    const extent = {
      BottomRight: Object({ Latitude: 67.5715, Longitude: 33.1458 }),
      TopLeft: Object({ Latitude: 70.7978, Longitude: 21.4343 }),
    };

    await waitForMapViewDebounce();

    service.isExtentCriteriaActive.set(true);
    expect(service.criteria().Extent).toEqual(extent);

    service.isExtentCriteriaActive.set(false);
    expect(service.criteria().Extent).toBeUndefined();

    // Sjekk at ikke extent legges til om det kommer et nytt mapView
    mapView$.next(createMapView(70.7978, 21.4343, 67.5715, 34.1458));
    await waitForMapViewDebounce();
    expect(service.isExtentCriteriaActive()).toBe(false);
    expect(service.criteria().Extent).toBeUndefined();

    // Sjekk at man kan skru det på igjen
    service.isExtentCriteriaActive.set(true);
    expect(service.criteria().Extent).toBeDefined();
  });

  it('no extent should always set isExtentCriteriaActive to false', async () => {
    const mv = createMapView(70.7978, 21.4343, 67.5715, 33.1458);
    const { service, mapView$ } = init();

    // Skal initielt være avskrudd siden vi ikke har noe kartutsnitt
    expect(service.isExtentCriteriaActive()).toBe(false);
    expect(service.criteria().Extent).toBeUndefined();

    mapView$.next(mv);
    await waitForMapViewDebounce();
    // Skal nå ha fått et kartutsnitt
    expect(service.isExtentCriteriaActive()).toBe(true);
    expect(service.criteria().Extent).toBeDefined();

    // Usikker på om dette faktisk kan skje etter oppstarten av appen, hvis man allerede har et kartutsnitt
    mapView$.next(undefined);
    await waitForMapViewDebounce();
    expect(service.isExtentCriteriaActive()).toBe(false);
    expect(service.criteria().Extent).toBeUndefined();
  });

  it('region filter should set isExtentCriteriaActive to false)', async () => {
    const mv = createMapView(70.7978, 21.4343, 67.5715, 33.1458);
    const { service, mapView$ } = init();
    mapView$.next(mv);
    await waitForMapViewDebounce();

    // Kartutsnitt er nå aktivt i filteret
    expect(service.isExtentCriteriaActive()).toBe(true);
    expect(service.criteria().Extent).toBeDefined();

    // Legge til region bør deaktivere kartutsnitt-filter
    service.addRegion(1000);
    expect(service.isExtentCriteriaActive()).toBe(false);
    expect(service.criteria().Extent).toBeUndefined();

    // Kartutsnitt i criteriaWithExtent bør ikke påvirkes
    expect(service.criteriaWithExtent().Extent).toEqual({
      BottomRight: Object({ Latitude: 67.5715, Longitude: 33.1458 }),
      TopLeft: Object({ Latitude: 70.7978, Longitude: 21.4343 }),
    });
    expect(service.criteriaWithExtent().SelectedRegions).toEqual([1000]);
  });

  it('FromDtObsTime should be set or updated', () => {
    vi.setSystemTime(moment.tz('2000-12-24 08:00:00', 'Europe/Oslo').toDate());
    const { service } = init();
    service.setFromDate(moment(new Date('2000-12-24T00:00:00+01:00')).toISOString(true), false);
    expect(service.criteria().FromDtObsTime).toEqual('2000-12-24T00:00:00.000+01:00');
  });

  it('ToDtObsTime should be set or updated', () => {
    vi.setSystemTime(moment.tz('2000-12-24 08:00:00', 'Europe/Oslo').toDate());
    const { service } = init();
    service.setToDate(moment(new Date('2000-12-24T00:00:00+01:00')).toISOString(true));
    expect(service.criteria().ToDtObsTime).toEqual('2000-12-24T23:59:59.999+01:00');
  });

  it('ToDtObsTime and FromDtObsTime should be possible to update when daysBack initially is used', () => {
    vi.setSystemTime(moment.tz('2000-12-24 08:00:00', 'Europe/Oslo').toDate());
    const { service } = init({
      userSettings: {
        currentGeoHazard: [GeoHazard.Snow],
        observationDaysBack: [{ geoHazard: GeoHazard.Snow, daysBack: 4 }],
      },
    });
    // Teste useDaysBack er egentlig ikke så viktig og kan eventuelt fjernes.
    // Det som er viktig for oss er at riktig FromDtObsTime og ToDtObsTime settes.
    // Fjerner vi useDaysBack i servicen kan disse linjene fjernes.
    expect(service.useDaysBack()).toBe(true);
    expect(service.criteria().FromDtObsTime).toEqual('2000-12-20T00:00:00.000+01:00');

    service.setToDate(moment(new Date('2000-12-24T00:00:00+01:00')).toISOString(true));
    expect(service.useDaysBack()).toBe(false);
    expect(service.criteria().FromDtObsTime).toEqual('2000-12-20T00:00:00.000+01:00');
    expect(service.criteria().ToDtObsTime).toEqual('2000-12-24T23:59:59.999+01:00');
  });

  it('ToDtObsTime should be removed when updating fromDate with true', () => {
    vi.setSystemTime(moment.tz('2000-12-24 08:00:00', 'Europe/Oslo').toDate());
    const { service } = init({ queryPath: 'fromDate=2025-10-21&toDate=2025-11-04' });
    expect(service.fromDate()).toBeDefined();
    expect(service.toDate()).toBeDefined();

    service.setFromDate(moment(new Date('2000-12-24T00:00:00')).toISOString(true), true);
    expect(service.toDate()).toBeUndefined();
    expect(service.criteria().ToDtObsTime).toBeUndefined();
  });

  const expectSlushFlowCriteriaToExist = (criteria: SearchCriteriaRequestDto) => {
    //check that current criteria contains filter by slush flow
    expect(criteria.PropertyFilters?.length).toEqual(1);
    const filter = criteria.PropertyFilters?.[0];
    expect(filter?.Name).toEqual('AvalancheObs.AvalancheTID');
    expect(filter?.Value).toEqual('30');
    expect(filter?.Operator).toEqual(0);
  };

  it('slush flow filter should set the right criteria when turned on', () => {
    const { service } = init();
    service.setSlushFlow();
    expectSlushFlowCriteriaToExist(service.criteria());
  });

  it('slush flow filter should be removed from criteria when turned off', () => {
    const { service } = init({ queryPath: 'slushFlow=true' });

    // Sjekk at slush flow filter er aktivert pga query parameter
    expect(service.slushFlow()).toBe(true);
    expectSlushFlowCriteriaToExist(service.criteria());

    service.setSlushFlow(false);
    // Sjekk at sørpeskredfilter er deaktivert
    expect(service.criteria().PropertyFilters).toBeUndefined();
  });

  // Testen er deaktivert fordi dette vil kreve at både filter på sørpeskred og SelectedRegistrationTypes beregnes
  // basert på geoHazard. Eller at vi bruker en effect for å resette disse når geoHazard endres.
  // Jeg tror koden blir enklere å forstå hvis vi heller bruker reset-metoden til å
  // nullstille filterne når geoHazard har blitt endret i appen.
  it.skip('slush flow filter should be removed from criteria when we change geo hazard', () => {
    const { service, updateUserSettings } = init();
    service.setSlushFlow(); //turn filter by slush flow on
    expectSlushFlowCriteriaToExist(service.criteria());
    updateUserSettings({
      language: LangKey.nn,
      currentGeoHazard: [GeoHazard.Ice],
    });
    //check that current criteria does not contain filter by slush flow
    expect(service.criteria().PropertyFilters).toBeUndefined();
    expect(service.criteria().SelectedRegistrationTypes).toBeUndefined();
  });
});

//a separate suite because we want to add url parameters before we create the service
describe('SearchCriteriaService url parsing', () => {
  const wrongObservationTypeUrl = ['42,66', '23456', 'testMe'];

  const getService = (queryPath = '') => init({ queryPath }).service;

  beforeEach(() => {
    vi.useFakeTimers();
    moment.tz.setDefault('Europe/Oslo');
  });

  afterEach(() => {
    moment.tz.setDefault();
  });

  it('parsing of query parameter arrays should work', () => {
    expect(separatedStringToNumberArray('')).toEqual([]);
    expect(separatedStringToNumberArray(' ')).toEqual([]);
    expect(separatedStringToNumberArray('70 20')).toEqual([]);
    expect(separatedStringToNumberArray('70ikkelov20')).toEqual([]);
    expect(separatedStringToNumberArray('helt feil')).toEqual([]);
    expect(separatedStringToNumberArray('10')).toEqual([10]);
    expect(separatedStringToNumberArray('70~20~30~3001')).toEqual([70, 20, 30, 3001]);
    expect(separatedStringToNumberArray('~70~20~')).toEqual([70, 20]);
  });

  it('competence url filter works properly', () => {
    const service = getService('competence=150~105');
    const criteria = service.criteria();
    expect(criteria.ObserverCompetence).toEqual([150, 105]);
  });

  it('competence url filter with wrong params', () => {
    // Snø har standardverdier for kompetanse, så bruk en annen naturfare
    const { service } = init({
      queryPath: 'competence=150~string',
      userSettings: { currentGeoHazard: [GeoHazard.Ice] },
    });
    const criteria = service.criteria();
    expect(criteria.ObserverCompetence).toEqual(undefined);
  });

  it('nick name url filter should work', () => {
    const service = getService('nick=Oluf');
    const criteria = service.criteria();
    expect(criteria.ObserverNickName).toEqual('Oluf');
  });

  it('type url should work', () => {
    const service = getService('type=81.13~81.26~10');
    const criteria = service.criteria();
    expect(criteria.SelectedRegistrationTypes).toEqual([
      { Id: 10, SubTypes: [] },
      { Id: 81, SubTypes: [13, 26] },
    ]);
  });

  wrongObservationTypeUrl.forEach((test) => {
    it('type url wrong format, set undefined in criteria', () => {
      const service = getService(`type=${test}`);
      const criteria = service.criteria();
      expect(criteria.SelectedRegistrationTypes).toEqual(undefined);
    });
  });

  it('orderBy url filter should work', () => {
    const service = getService('orderBy=changeTime');
    const criteria = service.criteria();
    //check that current criteria contains expected orderBy
    expect(criteria.OrderBy).toEqual('DtChangeTime');
  });

  it('orderBy url filter should work', () => {
    const service = getService('orderBy=obsTime');
    const criteria = service.criteria();
    //check that current criteria contains expected orderBy
    expect(criteria.OrderBy).toEqual('DtObsTime');
  });

  // TODO: Flytt test til test suite for userSettings, siden det er der denne parses fra url.
  // Det finnes allerede en test som sjekker at riktig GeoHazard settes på søkekriterene basert på det userSettings
  // tilbyr, og det er dette som er relevant å teste for søkekritere-servicen.
  it.skip('geo hazard url filter should work', () => {
    const service = getService('hazard=70');
    const criteria = service.criteria();
    expect(criteria.SelectedGeoHazards).toEqual([70]);
  });

  // TODO: Flytt test til test suite for userSettings, siden det er der denne parses fra url.
  // Det finnes allerede en test som sjekker at riktig GeoHazard settes på søkekriterene basert på det userSettings
  // tilbyr, og det er dette som er relevant å teste for søkekritere-servicen.
  it.skip('illegal geo hazard in url should return 10', () => {
    const service = getService('hazard=illegal');
    const criteria = service.criteria();
    //check that current criteria contains expected geo hazard
    expect(criteria.SelectedGeoHazards).toEqual([10]);
  });

  // TODO: Flytt test til test suite for userSettings, siden det er der denne parses fra url.
  // Det finnes allerede tester som sjekker at daysBack fra usersettings brukes riktig.
  it.skip('days back url filter should work', () => {
    const queryPath = 'daysBack=1';
    vi.setSystemTime(moment.tz('2000-12-24 08:00:00', 'Europe/Oslo').toDate());
    const service = getService(queryPath);
    const criteria = service.criteria();
    //check that criteria contains correct from time. Should be 1 day earlier at midnight
    expect(criteria.FromDtObsTime).toEqual('2000-12-23T00:00:00.000+01:00');
  });

  it('toDate and fromDate filter should work', () => {
    const service = getService('fromDate=2020-12-24&toDate=2022-12-24');
    const criteria = service.criteria();
    expect(criteria.FromDtObsTime).toEqual('2020-12-24T00:00:00.000+01:00');
    expect(criteria.ToDtObsTime).toEqual('2022-12-24T23:59:59.999+01:00');
  });

  it('slush flow filter should be activated by url', () => {
    const service = getService('slushFlow=true');
    const criteria = service.criteria();
    //check that current criteria contains filter by slush flow
    expect(criteria.PropertyFilters?.length).toEqual(1);
    const filter = criteria.PropertyFilters?.[0];
    expect(filter?.Name).toEqual('AvalancheObs.AvalancheTID');
    expect(filter?.Value).toEqual('30');
    expect(filter?.Operator).toEqual(0);
  });

  it('slush flow filter should not become active if query param is false', () => {
    const service = getService('slushFlow=false');
    const criteria = service.criteria();
    //check that current criteria does not contain filter by slush flow
    expect(criteria.PropertyFilters).toBeUndefined();
  });
});
