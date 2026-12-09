import 'src/global-polyfill';
import { from, Observable } from 'rxjs';
import { DoWork, runWorker } from 'observable-webworker';
import { bboxPolygon, booleanContains, booleanWithin, point, buffer, booleanIntersects } from '@turf/turf';
import { GeoHazard } from 'src/app/modules/common-core/models';
import { switchMap } from 'rxjs/operators';
import { settings } from '../../../../settings';
import regions from './../../../../assets/json/regions-simple-polygons.json';
import { IRegionInViewOutput, IRegionInViewInput } from './region-in-view-models';
import type { BBox, Feature, FeatureCollection, Geometry, GeometryCollection, MultiPolygon, Polygon } from 'geojson';

// Relativ til workerens URL, som ligger i samme mappe som index.html
const AVALANCHE_REGION_POLYGONS_URL = 'assets/json/avalanche-region-polygons.geojson';

export class RegionInViewWorker implements DoWork<IRegionInViewInput, IRegionInViewOutput> {
  private avalancheRegions: Promise<FeatureCollection> | undefined;

  /** Henter snøskredpolygonene første gang de trengs. Feiler hentingen, prøver neste kartutsnitt igjen. */
  private loadAvalancheRegions(): Promise<FeatureCollection> {
    this.avalancheRegions ??= fetch(new URL(AVALANCHE_REGION_POLYGONS_URL, self.location.href))
      .then((response) => {
        if (!response.ok) {
          throw new Error(`${AVALANCHE_REGION_POLYGONS_URL} svarte ${response.status}`);
        }
        return response.json() as Promise<FeatureCollection>;
      })
      .catch((error) => {
        this.avalancheRegions = undefined;
        throw error;
      });
    return this.avalancheRegions;
  }

  private isInsideOrIntersects(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    firstGeometry: Geometry | Feature<any>,
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    secondGeometry: Geometry | Feature<any>
  ): boolean {
    return (
      booleanIntersects(firstGeometry, secondGeometry) ||
      booleanContains(firstGeometry, secondGeometry) ||
      booleanContains(secondGeometry, firstGeometry)
    );
  }

  private async getRegions(geoHazards: GeoHazard[]): Promise<FeatureCollection> {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return geoHazards[0] === GeoHazard.Snow ? this.loadAvalancheRegions() : (regions as any);
  }

  private getFeaturesInViewBounds(currentViewAsPolygon: Feature<Polygon>, allRegions: FeatureCollection) {
    return allRegions.features.filter((f) =>
      this.isInsideOrIntersects(f.geometry as Polygon, currentViewAsPolygon.geometry)
    );
  }

  private getFeatureInPoint(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    coordinates: Geometry | Feature<any>,
    featuresInViewBounds: Feature<
      Geometry | GeometryCollection,
      {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        [name: string]: any;
      }
    >[]
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  ): Feature<Geometry | GeometryCollection, { [name: string]: any }> {
    // Region that center view point is inside
    const firstAndBest = (featuresInViewBounds || []).find((f) =>
      booleanWithin(coordinates, f.geometry as Feature<Polygon | MultiPolygon> | Polygon | MultiPolygon)
    );
    return firstAndBest;
  }

  public work(input$: Observable<IRegionInViewInput>): Observable<IRegionInViewOutput> {
    return input$.pipe(
      switchMap((mapView) =>
        from(
          this.getRegions(mapView.geoHazards).then(
            (allRegions) => this.findRegionsInView(mapView, allRegions),
            (error) => {
              // Workeren har ikke LoggingService
              // eslint-disable-next-line no-console
              console.error('Kunne ikke hente regionpolygoner', error);
              return { regionInCenter: null, regionsInViewBounds: [], regionsInViewBuffer: [] };
            }
          )
        )
      )
    );
  }

  private findRegionsInView(mapView: IRegionInViewInput, allRegions: FeatureCollection): IRegionInViewOutput {
    const featureName =
      mapView.geoHazards[0] === GeoHazard.Snow
        ? settings.services.warning.Snow.featureName
        : settings.services.warning.Soil.featureName;
    const center = point([mapView.center.lng, mapView.center.lat]);

    // Geojson features that are inside or intersect the current view bounds
    const currentViewAsPolygon: Feature<Polygon> = bboxPolygon(mapView.bounds as BBox);
    const featuresInViewBounds = this.getFeaturesInViewBounds(currentViewAsPolygon, allRegions);
    const featureInCenter = this.getFeatureInPoint(center, featuresInViewBounds);

    // Geojson features that are inside or intersect a buffer of 150 km
    const buff = buffer(center, 150, { units: 'kilometers' });
    const featuresInViewBuffer = allRegions.features.filter((f) =>
      this.isInsideOrIntersects(f.geometry as Polygon, buff.geometry)
    );

    return {
      regionInCenter: featureInCenter ? featureInCenter.properties[featureName].toString() : null,
      regionsInViewBounds: featuresInViewBounds.map((f) => f.properties[featureName].toString()),
      regionsInViewBuffer: featuresInViewBuffer.map((f) => f.properties[featureName].toString()),
    };
  }
}

runWorker(RegionInViewWorker);
