import { HttpClient } from '@angular/common/http';
import { Service, inject } from '@angular/core';
import type { FeatureCollection, Polygon } from 'geojson';
import { firstValueFrom } from 'rxjs';
import { AvalancheRegion } from 'src/app/core/models/avalanche-region';
import { LoggingService } from 'src/app/modules/shared/services/logging/logging.service';

const DEBUG_TAG = 'AvalancheRegionPolygonsService';

/** Generert av scripts/update-avalanche-regions.mjs. Hentes ved kjøring, så polygonene havner ikke i noen bundle. */
const AVALANCHE_REGION_POLYGONS_URL = 'assets/json/avalanche-region-polygons.geojson';

export type AvalancheRegionPolygons = FeatureCollection<Polygon, AvalancheRegion>;

/** Henter polygonene til snøskredregionene første gang de trengs. */
@Service()
export class AvalancheRegionPolygonsService {
  private http = inject(HttpClient);
  private logger = inject(LoggingService);
  private polygons: Promise<AvalancheRegionPolygons> | undefined;

  /** Gir samme svar til alle kall. Feiler hentingen, prøver neste kall på nytt. */
  load(): Promise<AvalancheRegionPolygons> {
    this.polygons ??= firstValueFrom(this.http.get<AvalancheRegionPolygons>(AVALANCHE_REGION_POLYGONS_URL)).catch(
      (error) => {
        this.polygons = undefined;
        this.logger.error(error, DEBUG_TAG, 'Fikk ikke hentet polygonene til snøskredregionene');
        throw error;
      }
    );
    return this.polygons;
  }
}
