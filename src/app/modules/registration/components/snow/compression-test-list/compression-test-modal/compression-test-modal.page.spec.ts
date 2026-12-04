import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideIonicAngular } from '@ionic/angular';
import { provideTranslateService } from '@ngx-translate/core';
import { KdvSelectComponent } from 'src/app/components/kdv-select/kdv-select.component';
import { SelectComponent } from 'src/app/modules/shared/components/input/select/select.component';
import { HeaderColorDirective } from 'src/app/modules/shared/directives/header-color/header-color.directive';
import { ModalSaveOrDeleteButtonsComponent } from '../../../modal-save-or-delete-buttons/modal-save-or-delete-buttons.component';
import { NumericInputComponent } from '../../../numeric-input/numeric-input.component';
import { TextCommentComponent } from '../../../text-comment/text-comment.component';
import { CompressionTestModalPage } from './compression-test-modal.page';

describe('CompressionTestModalPage', () => {
  let component: CompressionTestModalPage;
  let fixture: ComponentFixture<CompressionTestModalPage>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideIonicAngular(), provideTranslateService()],
    });
    // Replace child components that depend on database/settings services with unknown elements
    TestBed.overrideComponent(CompressionTestModalPage, {
      remove: {
        imports: [
          HeaderColorDirective,
          KdvSelectComponent,
          ModalSaveOrDeleteButtonsComponent,
          NumericInputComponent,
          SelectComponent,
          TextCommentComponent,
        ],
      },
      add: { schemas: [CUSTOM_ELEMENTS_SCHEMA] },
    });
    fixture = TestBed.createComponent(CompressionTestModalPage);
    component = fixture.componentInstance;
  });

  describe('fracture type', () => {
    const fractureTypeSelect = () =>
      fixture.nativeElement.querySelector('app-kdv-select[kdvKey="Snow_ComprTestFractureKDV"]');

    // CTV, CTE, CTM, CTH
    for (const propagationTid of [11, 12, 13, 14]) {
      it(`should be shown for CT test with PropagationTID ${propagationTid}`, () => {
        component.propagationTid.set(propagationTid);
        fixture.detectChanges();
        expect(fractureTypeSelect()).not.toBeNull();
      });
    }

    // undefined, NotGiven, LBT, CTN, ECTPV, ECTP, ECTN, ECTX, PSTEnd, PSTSF, PSTArr, RB
    for (const propagationTid of [undefined, 0, 5, 15, 21, 22, 23, 24, 31, 32, 33, 41]) {
      it(`should be hidden for PropagationTID ${propagationTid}`, () => {
        component.propagationTid.set(propagationTid);
        fixture.detectChanges();
        expect(fractureTypeSelect()).toBeNull();
      });
    }
  });
});
