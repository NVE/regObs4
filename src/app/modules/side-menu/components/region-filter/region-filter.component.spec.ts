import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';
import { SearchCriteriaService } from 'src/app/core/services/search-criteria/search-criteria.service';
import { provideMock } from 'src/testing/provide-mock';
import { provideTestLogger } from 'src/testing/test-logging';
import { RegionFilterComponent } from './region-filter.component';

describe('RegionFilterComponent', () => {
  let fixture: ComponentFixture<RegionFilterComponent>;

  async function render(selectedRegions: number[]) {
    TestBed.configureTestingModule({
      imports: [RegionFilterComponent],
      providers: [
        provideTranslateService(),
        provideTestLogger(),
        // Regionlista er bundlet, så filteret skal ikke gjøre noen forespørsler
        provideHttpClient(),
        provideHttpClientTesting(),
        provideMock(SearchCriteriaService, { searchCriteria$: of({ Extent: null, SelectedRegions: selectedRegions }) }),
      ],
    });
    fixture = TestBed.createComponent(RegionFilterComponent);
    await fixture.whenStable();
  }

  afterEach(() => {
    TestBed.inject(HttpTestingController).verify();
  });

  function checkboxesInAccordion(index: number): HTMLIonCheckboxElement[] {
    const accordion = fixture.nativeElement.querySelectorAll('ion-accordion')[index];
    return Array.from(accordion.querySelectorAll('ion-checkbox'));
  }

  function names(checkboxes: HTMLIonCheckboxElement[]): string[] {
    return checkboxes.map((c) => c.textContent.trim());
  }

  it('lists regions with fixed forecasts first and the others in the second list, in ID order', async () => {
    await render([]);

    const aRegions = names(checkboxesInAccordion(0));
    const bRegions = names(checkboxesInAccordion(1));
    expect(aRegions).toHaveLength(24);
    expect(bRegions).toHaveLength(22);
    expect(aRegions.slice(0, 3)).toEqual(['Nordenskiöld Land', 'Finnmarkskysten', 'Vest-Finnmark']);
    expect(bRegions.slice(0, 2)).toEqual(['Svalbard øst', 'Svalbard vest']);
    expect(aRegions).toContain('Helgeland');
  });

  it('checks the regions in the search criteria', async () => {
    await render([3006]);

    const checked = checkboxesInAccordion(0).filter((c) => c.checked);
    expect(names(checked)).toEqual(['Finnmarkskysten']);
  });
});
