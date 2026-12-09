import { GeoHazard } from 'src/app/modules/common-core/models';
import { toAvalancheWarningGroups } from './avalanche-warning-groups';

describe('toAvalancheWarningGroups', () => {
  it('makes an empty Snow warning group per region', () => {
    const groups = toAvalancheWarningGroups([
      { id: 3006, name: 'Finnmarkskysten', type: 'A' },
      { id: 3038, name: 'Agder sør', type: 'B' },
    ]);

    expect(groups).toEqual([
      {
        id: '3006_10',
        regionId: '3006',
        regionName: 'Finnmarkskysten',
        regionType: 'A',
        counties: [],
        geoHazard: GeoHazard.Snow,
        warnings: [],
      },
      {
        id: '3038_10',
        regionId: '3038',
        regionName: 'Agder sør',
        regionType: 'B',
        counties: [],
        geoHazard: GeoHazard.Snow,
        warnings: [],
      },
    ]);
  });
});
