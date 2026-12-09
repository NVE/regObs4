import { CheckboxCustomEvent, IonAccordion, IonCheckbox, IonItem, IonList, IonLabel } from '@ionic/angular';
import { ChangeDetectionStrategy, Component, Signal, computed, inject } from '@angular/core';
import { distinctUntilChanged, map, Observable } from 'rxjs';
import { SearchCriteriaService } from 'src/app/core/services/search-criteria/search-criteria.service';
import { HeaderWithSelectedItemsComponent } from '../header-with-selected-items/header-with-selected-items.component';
import { arrayHasNotChanged } from '../filter-menu/filter-menu.component';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslatePipe } from '@ngx-translate/core';
import { AVALANCHE_REGIONS, AvalancheRegion } from 'src/app/core/models/avalanche-region';

interface RegionOption extends AvalancheRegion {
  checked: boolean;
}

@Component({
  selector: 'app-region-filter',
  templateUrl: './region-filter.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [IonLabel, IonAccordion, IonCheckbox, IonItem, IonList, HeaderWithSelectedItemsComponent, TranslatePipe],
})
/** Filtervalg for region / område */
export class RegionFilterComponent {
  private searchCriteriaService = inject(SearchCriteriaService);

  regions: Signal<RegionOption[]> = toSignal(this.getSnowRegions(), { initialValue: [] });
  aRegions = computed(() => this.regions().filter((r) => r.type === 'A'));
  bRegions = computed(() => this.regions().filter((r) => r.type === 'B')); // regioner uten fast varsling
  selectedAregionNames = computed((): string[] => {
    return this.aRegions()
      .filter((r) => r.checked)
      .map((r) => r.name);
  });
  selectedBregionNames = computed((): string[] => {
    return this.bRegions()
      .filter((r) => r.checked)
      .map((r) => r.name);
  });
  showARegionNames = computed(() => {
    if (this.selectedBregionNames().length === 0) {
      return true;
    }
    return this.selectedAregionNames().length > 0;
  });
  showBRegionNames = computed(() => {
    if (this.selectedAregionNames().length === 0) {
      return true;
    }
    return this.selectedBregionNames().length > 0;
  });

  regionCheckBoxChanged(event: CheckboxCustomEvent<RegionOption>) {
    if (event.detail.checked) {
      this.searchCriteriaService.addRegion(event.detail.value.id);
    } else {
      this.searchCriteriaService.removeRegion(event.detail.value.id);
    }
  }

  private getSnowRegions(): Observable<RegionOption[]> {
    // Bruker søkekriteriene til å markere hvilke regioner som er valgt
    return this.searchCriteriaService.searchCriteria$.pipe(
      map((searchCriteria) => searchCriteria.SelectedRegions || []),
      distinctUntilChanged((prev, curr) => arrayHasNotChanged(prev, curr)),
      map((selectedRegions) => AVALANCHE_REGIONS.map((r) => ({ ...r, checked: selectedRegions.includes(r.id) })))
    );
  }
}
