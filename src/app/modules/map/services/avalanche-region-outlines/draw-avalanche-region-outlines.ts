import { Injector, Signal, computed, effect, resource } from '@angular/core';
import L from 'leaflet';
import { GeoHazard } from 'src/app/modules/common-core/models';
import { SearchCriteriaRequestDto } from 'src/app/modules/common-regobs-api';
import { AvalancheRegionPolygonsService } from './avalanche-region-polygons.service';

const PANE = 'avalancheRegionOutlines';

/** Under overlayPane (400), der Plans og obsturer tegnes, og markerPane (600), der observasjonene ligger. */
const PANE_Z_INDEX = 350;

const outlineStyle: L.PathOptions = {
  color: '#0b5394',
  weight: 2,
  fill: false,
  interactive: false,
};

/** Snøskredregionene i søket, men bare når naturfaren er snø. */
function selectedAvalancheRegionIds(criteria: SearchCriteriaRequestDto): number[] {
  if (!criteria.SelectedGeoHazards?.includes(GeoHazard.Snow)) {
    return [];
  }
  return criteria.SelectedRegions ?? [];
}

/**
 * Tegner omrisset av de valgte snøskredregionene i søkekriteriene i kartet, så lenge injectoren lever.
 * Kartet flyttes ikke. Polygonene hentes først når en region er valgt.
 */
export function drawAvalancheRegionOutlines(
  map: L.Map,
  criteria: Signal<SearchCriteriaRequestDto>,
  injector: Injector
): void {
  const polygonService = injector.get(AvalancheRegionPolygonsService);

  const regionIds = computed(() => selectedAvalancheRegionIds(criteria()), {
    equal: (a, b) => a.length === b.length && a.every((id, i) => id === b[i]),
  });
  const anyRegionSelected = computed(() => regionIds().length > 0);

  // Ressursen starter en ny forespørsel hver gang valget endres, så en feilet henting prøves igjen
  // ved neste valg. Tjenesten gir samme svar til alle kall, så polygonene hentes likevel bare én gang.
  const polygons = resource({
    // undefined holder ressursen i ro, så ingenting hentes før en region er valgt
    params: () => (anyRegionSelected() ? regionIds() : undefined),
    loader: () => polygonService.load(),
    injector,
  });

  map.createPane(PANE).style.zIndex = String(PANE_Z_INDEX);
  const layer = L.geoJSON(undefined, { pane: PANE, style: outlineStyle }).addTo(map);

  effect(
    () => {
      layer.clearLayers();
      const ids = regionIds();
      if (ids.length === 0 || !polygons.hasValue()) {
        return;
      }
      for (const feature of polygons.value().features) {
        if (ids.includes(feature.properties.id)) {
          layer.addData(feature);
        }
      }
    },
    { injector }
  );
}
