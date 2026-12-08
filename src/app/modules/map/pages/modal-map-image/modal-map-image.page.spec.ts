import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ModalController } from '@ionic/angular';
import { provideTranslateService } from '@ngx-translate/core';
import L from 'leaflet';
import { of } from 'rxjs';
import { UserSetting } from 'src/app/core/models/user-settings.model';
import { UserSettingService } from 'src/app/core/services/user-setting/user-setting.service';
import { GeoHazard } from 'src/app/modules/common-core/models';
import { injectMock, provideMock } from 'src/testing/provide-mock';
import { provideTestLogger } from 'src/testing/test-logging';
import { ModalMapImagePage } from './modal-map-image.page';

describe('ModalMapImagePage', () => {
  let fixture: ComponentFixture<ModalMapImagePage>;

  beforeEach(async () => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({
      imports: [ModalMapImagePage],
      providers: [
        provideTranslateService(),
        provideTestLogger(),
        provideMock(ModalController, { dismiss: vi.fn(async () => true) }),
        // MapLayersService velger kartlag ut fra brukerens innstillinger
        provideMock(UserSettingService, { userSetting$: of({} as UserSetting) }),
      ],
    });
    fixture = TestBed.createComponent(ModalMapImagePage);
    fixture.componentRef.setInput('location', { latLng: L.latLng([60, 10]), geoHazard: GeoHazard.Snow });
    await vi.advanceTimersByTimeAsync(0);
    await fixture.whenStable();
    // MapImageComponent kaller invalidateSize på kartet ti ganger med 50 ms mellomrom etter at det er klart.
    // Kjør dem ferdig her, ellers kommer de etter at kartet er fjernet, og Leaflet kaster feil.
    await vi.advanceTimersByTimeAsync(500);
  });

  it('shows a Leaflet map of the location', () => {
    expect(fixture.nativeElement.querySelector('app-map-image .leaflet-container')).not.toBeNull();
  });

  it('dismisses the modal from the close button', () => {
    fixture.nativeElement.querySelector('.close-button').click();

    expect(injectMock(ModalController).dismiss).toHaveBeenCalledOnce();
  });
});
