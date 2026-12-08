import { signal } from '@angular/core';
import type { Mocked } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';
import { SearchCriteriaService } from 'src/app/core/services/search-criteria/search-criteria.service';
import { UserSettingService } from 'src/app/core/services/user-setting/user-setting.service';
import { GeoHazard, LangKey } from 'src/app/modules/common-core/models';
import { GeoHelperService } from 'src/app/modules/shared/services/geo-helper/geo-helper.service';
import { provideMock } from 'src/testing/provide-mock';
import { ShowFilterCriteriaComponent } from './show-filter-criteria.component';

// Mocked<T> typer signaler som vi.fn(), så et ekte signal må castes
const mockSignal = <T>(value: T) => signal(value) as unknown as Mocked<SearchCriteriaService>['fromDate'];

describe('ShowFilterCriteriaComponent', () => {
  let fixture: ComponentFixture<ShowFilterCriteriaComponent>;

  async function render(showObservations: boolean, fromDate?: string) {
    TestBed.configureTestingModule({
      imports: [ShowFilterCriteriaComponent],
      providers: [
        provideTranslateService(),
        provideMock(UserSettingService, {
          showObservations$: of(showObservations),
          currentGeoHazard$: of([GeoHazard.Snow]),
          daysBackForCurrentGeoHazard$: of(2),
          language$: of(LangKey.nb),
        }),
        provideMock(GeoHelperService, { getName$: vi.fn(() => of('Snø')) }),
        provideMock(SearchCriteriaService, { fromDate: mockSignal(fromDate), toDate: mockSignal(undefined) }),
      ],
    });
    fixture = TestBed.createComponent(ShowFilterCriteriaComponent);
    await fixture.whenStable();
  }

  it('says that observations are turned off', async () => {
    await render(false);

    expect(fixture.nativeElement.textContent).toContain('MENU.DEACTIVATE_OBSERVATIONS');
    expect(fixture.nativeElement.textContent).not.toContain('FILTER_DESCRIPTION.FILTER');
  });

  it('describes the geohazard and from date filter when observations are shown', async () => {
    await render(true, '2026-12-01T00:00:00.000+01:00');

    const text = fixture.nativeElement.textContent;
    expect(text).toContain('FILTER_DESCRIPTION.GEOHAZARD_TYPE_WITH_OBSERVATIONS_SUFFIX');
    expect(text).toContain('FILTER_DESCRIPTION.TIME_DESCRIPTION_SUBMITTED_AFTER');
    expect(text).not.toContain('MENU.DEACTIVATE_OBSERVATIONS');
  });
});
