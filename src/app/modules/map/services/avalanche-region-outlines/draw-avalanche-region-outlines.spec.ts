import { ApplicationRef, Injector, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import L from 'leaflet';
import { SearchCriteriaRequestDto } from 'src/app/modules/common-regobs-api';
import { GeoHazard } from 'src/app/modules/common-core/models';
import { SearchCriteriaService } from 'src/app/core/services/search-criteria/search-criteria.service';
import { injectMock, provideMock } from 'src/testing/provide-mock';
import { AvalancheRegionPolygons, AvalancheRegionPolygonsService } from './avalanche-region-polygons.service';
import { drawAvalancheRegionOutlines } from './draw-avalanche-region-outlines';

const square = (lng: number, lat: number): [number, number][][] => [
  [
    [lng, lat],
    [lng + 1, lat],
    [lng + 1, lat + 1],
    [lng, lat + 1],
    [lng, lat],
  ],
];

const polygons: AvalancheRegionPolygons = {
  type: 'FeatureCollection',
  features: [
    {
      type: 'Feature',
      properties: { id: 3011, name: 'Tromsø', type: 'A' },
      geometry: { type: 'Polygon', coordinates: square(18, 69) },
    },
    {
      type: 'Feature',
      properties: { id: 3012, name: 'Lyngen', type: 'A' },
      geometry: { type: 'Polygon', coordinates: square(20, 69) },
    },
    {
      type: 'Feature',
      properties: { id: 3013, name: 'Sør-Troms', type: 'A' },
      geometry: { type: 'Polygon', coordinates: square(17, 68) },
    },
  ],
};

/** ID-ene til regionene som er tegnet i kartet. */
function outlinedRegionIds(map: L.Map): number[] {
  const ids: number[] = [];
  map.eachLayer((layer) => {
    const feature = (layer as L.Layer & { feature?: GeoJSON.Feature }).feature;
    if (layer instanceof L.Polygon && feature) {
      ids.push(feature.properties?.['id']);
    }
  });
  return ids.sort();
}

describe('drawAvalancheRegionOutlines', () => {
  let map: L.Map;
  let container: HTMLDivElement;
  let criteria: ReturnType<typeof signal<SearchCriteriaRequestDto>>;

  beforeEach(() => {
    container = document.createElement('div');
    container.style.width = '400px';
    container.style.height = '400px';
    document.body.appendChild(container);
    map = L.map(container, { center: [65, 15], zoom: 4 });

    criteria = signal<SearchCriteriaRequestDto>({ SelectedGeoHazards: [GeoHazard.Snow, GeoHazard.Weather] });
    TestBed.configureTestingModule({
      providers: [
        // criteria er et signal på den ekte tjenesten, så mocken får et skrivbart signal
        provideMock(SearchCriteriaService, { criteria } as never),
        provideMock(AvalancheRegionPolygonsService, { load: vi.fn(async () => polygons) }),
      ],
    });
  });

  afterEach(() => {
    map.remove();
    container.remove();
  });

  async function draw() {
    drawAvalancheRegionOutlines(map, TestBed.inject(Injector));
    await settle();
  }

  async function settle() {
    await TestBed.inject(ApplicationRef).whenStable();
  }

  it('draws the selected region when the geo hazard is Snow', async () => {
    criteria.set({ SelectedGeoHazards: [GeoHazard.Snow, GeoHazard.Weather], SelectedRegions: [3011] });

    await draw();

    expect(outlinedRegionIds(map)).toEqual([3011]);
  });

  it('draws every selected region', async () => {
    criteria.set({ SelectedGeoHazards: [GeoHazard.Snow, GeoHazard.Weather], SelectedRegions: [3011, 3013] });

    await draw();

    expect(outlinedRegionIds(map)).toEqual([3011, 3013]);
  });

  it('removes a region when it is unticked', async () => {
    criteria.set({ SelectedGeoHazards: [GeoHazard.Snow, GeoHazard.Weather], SelectedRegions: [3011, 3013] });
    await draw();

    criteria.set({ SelectedGeoHazards: [GeoHazard.Snow, GeoHazard.Weather], SelectedRegions: [3013] });
    await settle();

    expect(outlinedRegionIds(map)).toEqual([3013]);
  });

  it('removes all outlines when the filters are reset', async () => {
    criteria.set({ SelectedGeoHazards: [GeoHazard.Snow, GeoHazard.Weather], SelectedRegions: [3011, 3013] });
    await draw();

    criteria.set({ SelectedGeoHazards: [GeoHazard.Snow, GeoHazard.Weather] });
    await settle();

    expect(outlinedRegionIds(map)).toEqual([]);
  });

  it('draws nothing when the geo hazard is not Snow', async () => {
    criteria.set({ SelectedGeoHazards: [GeoHazard.Soil, GeoHazard.Weather], SelectedRegions: [3011] });

    await draw();

    expect(outlinedRegionIds(map)).toEqual([]);
    expect(injectMock(AvalancheRegionPolygonsService).load).not.toHaveBeenCalled();
  });

  it('does not load the polygons before a region is selected', async () => {
    await draw();

    expect(injectMock(AvalancheRegionPolygonsService).load).not.toHaveBeenCalled();

    criteria.set({ SelectedGeoHazards: [GeoHazard.Snow, GeoHazard.Weather], SelectedRegions: [3012] });
    await settle();

    expect(outlinedRegionIds(map)).toEqual([3012]);
    expect(injectMock(AvalancheRegionPolygonsService).load).toHaveBeenCalledOnce();
  });

  it('does not move the map', async () => {
    criteria.set({ SelectedGeoHazards: [GeoHazard.Snow, GeoHazard.Weather], SelectedRegions: [3011, 3012] });

    await draw();

    expect(map.getCenter()).toEqual(L.latLng(65, 15));
    expect(map.getZoom()).toBe(4);
  });

  it('draws plain, non-interactive lines below the observation markers', async () => {
    criteria.set({ SelectedGeoHazards: [GeoHazard.Snow, GeoHazard.Weather], SelectedRegions: [3011] });

    await draw();

    const path = container.querySelector<SVGPathElement>('.leaflet-avalancheRegionOutlines-pane path');
    expect(path).not.toBeNull();
    expect(path?.classList).not.toContain('leaflet-interactive');
    expect(path?.getAttribute('fill')).toBe('none');
    // Leaflet legger overlayPane på z-index 400 og markerPane på 600
    expect(Number(map.getPane('avalancheRegionOutlines')?.style.zIndex)).toBeLessThan(400);
  });
});
