import { GeoHazard } from 'src/app/modules/common-core/models';

export interface IRegionInViewInput {
  /** Echoed back in the output, so the result can be matched with the map view it belongs to */
  requestId: number;
  bounds: number[];
  center: { lat: number; lng: number };
  geoHazards: GeoHazard[];
}

export interface IRegionInViewOutput {
  requestId: number;
  regionInCenter: string;
  regionsInViewBounds: string[];
  regionsInViewBuffer: string[];
}
