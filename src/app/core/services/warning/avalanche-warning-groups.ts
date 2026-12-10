import { GeoHazard } from 'src/app/modules/common-core/models';
import { AvalancheRegion } from '../../models/avalanche-region';
import { IWarningGroup } from './warning-group.interface';

/** Tomme varselgrupper for snøskred, som vises før varslene er lastet ned */
export function toAvalancheWarningGroups(regions: readonly AvalancheRegion[]): IWarningGroup[] {
  return regions.map((region) => ({
    id: `${region.id}_${GeoHazard.Snow}`,
    regionId: `${region.id}`,
    regionName: region.name,
    regionType: region.type,
    counties: [],
    geoHazard: GeoHazard.Snow,
    warnings: [],
  }));
}
