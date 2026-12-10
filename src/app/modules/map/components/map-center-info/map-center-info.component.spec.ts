import { ComponentFixture, TestBed } from '@angular/core/testing';
import { firstValueFrom, NEVER, of } from 'rxjs';
import { provideTranslateService, TranslateService } from '@ngx-translate/core';
import L from 'leaflet';
import { MapCenterInfoComponent } from './map-center-info.component';
import { MapService } from '../../services/map/map.service';
import { MapSearchService } from '../../services/map-search/map-search.service';
import { GeoPositionService } from 'src/app/core/services/geo-position/geo-position.service';
import { UserSettingService } from 'src/app/core/services/user-setting/user-setting.service';
import { HelperService } from 'src/app/core/services/helpers/helper.service';
import { ExternalLinkService } from 'src/app/core/services/external-link/external-link.service';
import { UserSetting } from 'src/app/core/models/user-settings.model';
import { ToastController } from '@ionic/angular';
import { provideMock } from 'src/testing/provide-mock';
import { provideTestLogger } from 'src/testing/test-logging';

describe('MapCenterInfoComponent – visning av høyde og bratthet', () => {
  let component: MapCenterInfoComponent;
  let fixture: ComponentFixture<MapCenterInfoComponent>;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [MapCenterInfoComponent],
      providers: [
        provideTranslateService(),
        provideTestLogger(),
        provideMock(MapService, { followMode$: NEVER, relevantMapChangeWithInitialView$: NEVER }),
        provideMock(GeoPositionService, { currentPosition$: NEVER }),
        provideMock(UserSettingService, { userSetting$: of({ useMagneticBearing: true } as UserSetting) }),
        provideMock(MapSearchService),
        provideMock(HelperService, { getDistanceText: vi.fn(() => '') }),
        provideMock(ExternalLinkService),
        provideMock(ToastController),
      ],
    });

    fixture = TestBed.createComponent(MapCenterInfoComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  async function setValues(elevation: number | undefined, steepness: number | undefined) {
    component.elevation.set(elevation);
    component.steepness.set(steepness);
    await fixture.whenStable();
  }

  function getElevationSteepnessRow(): HTMLElement | null {
    const rows = fixture.nativeElement.querySelectorAll('[name="map-center-info-row"]');
    // Første rad kan være stedsnavn, vi vil ha raden med høyde/bratthet
    for (const row of rows) {
      if (row.textContent?.includes('ABOVE_SEA_LEVEL') || row.querySelector('.steepness-triangle')) {
        return row;
      }
    }
    return null;
  }

  it('viser kun bratthet (ikke høyde eller komma) når høyde er undefined', async () => {
    await setValues(undefined, 30);

    const row = getElevationSteepnessRow();
    expect(row?.textContent).not.toContain('ABOVE_SEA_LEVEL');
    expect(row?.textContent).toContain('30');
    expect(row?.textContent).not.toContain(',');
  });

  it('viser kun høyde (ikke bratthet eller komma) når høyde er 0 moh', async () => {
    await setValues(0, 30);

    const row = getElevationSteepnessRow();
    expect(row?.textContent).toContain('0');
    expect(row?.textContent).toContain('ABOVE_SEA_LEVEL');
    expect(row?.querySelector('.steepness-triangle')).toBeNull();
    expect(row?.textContent).not.toContain(',');
  });

  it('viser kun høyde (ikke bratthet eller komma) når bratthet er undefined', async () => {
    await setValues(500, undefined);

    const row = getElevationSteepnessRow();
    expect(row?.textContent).toContain('500');
    expect(row?.textContent).toContain('ABOVE_SEA_LEVEL');
    expect(row?.querySelector('.steepness-triangle')).toBeNull();
    expect(row?.textContent).not.toContain(',');
  });

  it('viser høyde, komma og bratthet-symbol når begge er satt og høyde er over 0', async () => {
    await setValues(500, 30);

    const row = getElevationSteepnessRow();
    expect(row?.textContent).toContain('500');
    expect(row?.textContent).toContain('ABOVE_SEA_LEVEL');
    expect(row?.textContent).toContain(',');
    expect(row?.textContent).toContain('30');
    expect(row?.querySelector('.steepness-triangle')).not.toBeNull();
  });

  it('viser ingenting når verken høyde eller bratthet er satt', async () => {
    await setValues(undefined, undefined);
    expect(getElevationSteepnessRow()).toBeNull();
  });

  it('formaterer koordinatene i Yr-lenken med tre desimaler', async () => {
    await firstValueFrom(TestBed.inject(TranslateService).use('nb'));
    component.mapCenter.set(new L.LatLng(59.1239, -4.5679));

    expect(component.yrUrl()).toBe('https://www.yr.no/nb/værvarsel/daglig-tabell/59.124,-4.568');
  });
});
