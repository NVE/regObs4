import avalancheRegionsJson from '../../../assets/json/avalanche-regions.json';

/** Snøskredregion uten polygon. Polygonene ligger i assets/json/avalanche-region-polygons.geojson. */
export interface AvalancheRegion {
  id: number;
  name: string;
  /** A = regioner med fast varsling, B = regioner uten fast varsling */
  type: 'A' | 'B';
}

/** Alle snøskredregioner, sortert på ID. Generert av scripts/update-avalanche-regions.mjs. */
export const AVALANCHE_REGIONS = avalancheRegionsJson as readonly AvalancheRegion[];
