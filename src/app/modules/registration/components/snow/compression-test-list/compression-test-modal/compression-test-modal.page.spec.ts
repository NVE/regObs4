import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActionSheetController, ModalController, Platform } from '@ionic/angular';
import { provideTranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';
import { ConfirmationModalService } from 'src/app/core/services/confirmation-modal/confirmation-modal.service';
import { UserSettingService } from 'src/app/core/services/user-setting/user-setting.service';
import { AppMode } from 'src/app/modules/common-core/models';
import { KdvService } from 'src/app/modules/common-registration/registration.services';
import { provideMock } from 'src/testing/provide-mock';
import { CompressionTestModalPage } from './compression-test-modal.page';

describe('CompressionTestModalPage', () => {
  let component: CompressionTestModalPage;
  let fixture: ComponentFixture<CompressionTestModalPage>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CompressionTestModalPage],
      providers: [
        provideTranslateService(),
        provideMock(KdvService, { getKdvRepositoryByKeyObservable: vi.fn(() => of([])) }),
        provideMock(UserSettingService, { appMode$: of(AppMode.Prod) }),
        provideMock(Platform, { is: vi.fn(() => false) }),
        provideMock(ModalController),
        provideMock(ActionSheetController),
        provideMock(ConfirmationModalService),
      ],
    });
    fixture = TestBed.createComponent(CompressionTestModalPage);
    component = fixture.componentInstance;
  });

  describe('fracture type', () => {
    const fractureTypeSelect = () =>
      fixture.nativeElement.querySelector('app-kdv-select[kdvKey="Snow_ComprTestFractureKDV"]');

    // CTV, CTE, CTM, CTH
    it.each([11, 12, 13, 14])('is shown for CT test with PropagationTID %s', async (propagationTid) => {
      component.propagationTid.set(propagationTid);
      await fixture.whenStable();

      expect(fractureTypeSelect()).not.toBeNull();
    });

    // undefined, NotGiven, LBT, CTN, ECTPV, ECTP, ECTN, ECTX, PSTEnd, PSTSF, PSTArr, RB
    it.each([undefined, 0, 5, 15, 21, 22, 23, 24, 31, 32, 33, 41])(
      'is hidden for PropagationTID %s',
      async (propagationTid) => {
        component.propagationTid.set(propagationTid);
        await fixture.whenStable();

        expect(fractureTypeSelect()).toBeNull();
      }
    );
  });
});
