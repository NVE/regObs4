import { HttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Platform } from '@ionic/angular';
import moment from 'moment';
import { GeoHazard, LangKey } from 'src/app/modules/common-core/models';
import { provideMock } from 'src/testing/provide-mock';
import { provideTestLogger } from 'src/testing/test-logging';
import warningApiTestResult from '../../../../assets/test/warning-api-test-result.json';
import warningApiTestTrond from '../../../../assets/test/warning-api-test-trond.json';
import floodResult18 from '../../../../../test-files/flood-result-18.json';
import { DataLoadService } from '../../../modules/data-load/services/data-load.service';
import { MapService } from '../../../modules/map/services/map/map.service';
import { DbHelperService } from '../db-helper/db-helper.service';
import { UserSettingService } from '../user-setting/user-setting.service';
import { IWarningApiResult } from './warning-api-result.interface';
import { WarningNativeService } from './warning-native.service';

describe('WarningNativeService', () => {
  let service: WarningNativeService;

  beforeEach(() => {
    // aggregateWarningRegions bruker ingen av avhengighetene, så de er tomme mocker
    TestBed.configureTestingModule({
      providers: [
        provideMock(HttpClient),
        provideMock(UserSettingService),
        provideMock(MapService),
        provideMock(DataLoadService),
        provideMock(Platform),
        provideMock(DbHelperService),
        provideTestLogger(),
      ],
    });
    service = TestBed.inject(WarningNativeService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('aggregateWarningRegions should return empty array', () => {
    const warningResult: IWarningApiResult[] = [];
    const result = service.aggregateWarningRegions(warningResult, GeoHazard.Soil, LangKey.nb);

    expect(result).toEqual([]);
  });

  it('aggregateWarningRegions same region should return highest warning level', () => {
    const warningResult: IWarningApiResult[] = [
      {
        Version: 1,
        ValidFrom: '2019-03-23T07:00:00',
        ValidTo: '2019-03-24T06:59:59',
        PublishTime: '2019-03-23T10:48:00',
        ActivityLevel: '1',
        MainText: '',
        CountyList: [
          {
            Id: '50',
            Name: 'Trøndelag',
            MunicipalityList: [],
          },
        ],
        MunicipalityCsvString: '1;',
      },
      {
        Version: 1,
        ValidFrom: '2019-03-23T07:00:00',
        ValidTo: '2019-03-24T06:59:59',
        PublishTime: '2019-03-23T10:48:00',
        ActivityLevel: '2',
        MainText: '',
        CountyList: [
          {
            Id: '50',
            Name: 'Trøndelag',
            MunicipalityList: [],
          },
        ],
        MunicipalityCsvString: '1;',
      },
    ];
    const result = service.aggregateWarningRegions(warningResult, GeoHazard.Soil, LangKey.nb);
    expect(result.length).toEqual(1);
    expect(result[0].id).toEqual('50_20');
    expect(result[0].warnings.length).toEqual(1);
    expect(result[0].warnings[0].warningLevel).toEqual(2);
  });

  it('aggregateWarningRegions same full api result test', () => {
    const warningResult: IWarningApiResult[] = warningApiTestResult;
    const result = service.aggregateWarningRegions(warningResult, GeoHazard.Soil, LangKey.nb);
    const trondelag = result.filter((x) => x.id === '50_20');
    const todaysWarnings = trondelag[0].warnings.filter((x) =>
      moment(x.validTo).startOf('day').isSame(moment('2019-03-24T05:59:59.000Z').startOf('day'))
    );
    expect(trondelag.length).toEqual(1);
    expect(todaysWarnings.length).toEqual(1);
    expect(todaysWarnings[0].warningLevel).toEqual(2);
  });

  it('aggregateWarningRegions trondelag api result test', () => {
    const warningResult: IWarningApiResult[] = warningApiTestTrond;
    const result = service.aggregateWarningRegions(warningResult, GeoHazard.Soil, LangKey.nb);
    const trondelag = result.filter((x) => x.id === '50_20');
    const todaysWarnings = trondelag[0].warnings.filter((x) =>
      moment(x.validTo).startOf('day').isSame(moment('2019-03-24T05:59:59.000Z').startOf('day'))
    );
    expect(trondelag.length).toEqual(1);
    expect(todaysWarnings.length).toEqual(1);
    expect(todaysWarnings[0].warningLevel).toEqual(2);
  });

  it('aggregateWarningRegions norland api result should show activity level 2', () => {
    const warningResult: IWarningApiResult[] = floodResult18;
    const result = service.aggregateWarningRegions(warningResult, GeoHazard.Water, LangKey.nb);
    const nordland = result.filter((x) => x.id === '18_60');
    const todaysWarnings = nordland[0].warnings.filter((x) =>
      moment(x.validTo).startOf('day').isSame(moment('2019-04-06T06:59:59.000Z').startOf('day'))
    );
    expect(nordland.length).toEqual(1);
    expect(todaysWarnings.length).toEqual(1);
    expect(todaysWarnings[0].warningLevel).toEqual(2);
  });
});
