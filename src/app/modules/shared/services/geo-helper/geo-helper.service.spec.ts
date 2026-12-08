import { TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { GeoHazard } from 'src/app/modules/common-core/models';
import { GeoHelperService } from './geo-helper.service';

describe('GeoHelperService.getTranslationKey', () => {
  let service: GeoHelperService;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideTranslateService()] });
    service = TestBed.inject(GeoHelperService);
  });

  it.each([
    { geoHazard: GeoHazard.Snow, key: 'GEO_HAZARDS.SNOW' },
    { geoHazard: GeoHazard.Water, key: 'GEO_HAZARDS.WATER' },
    { geoHazard: GeoHazard.Soil, key: 'GEO_HAZARDS.DIRT' },
    { geoHazard: GeoHazard.Ice, key: 'GEO_HAZARDS.ICE' },
  ])('returns $key for geoHazard $geoHazard', ({ geoHazard, key }) => {
    expect(service.getTranslationKey(geoHazard)).toBe(key);
  });
});
