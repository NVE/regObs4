import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ModalController } from '@ionic/angular';
import { provideTranslateService } from '@ngx-translate/core';
import { injectMock, provideMock } from 'src/testing/provide-mock';
import { SupportMapInfoPage } from '../../../../../map/pages/support-map-info/support-map-info.page';
import { SteepnessCommonLegendComponent } from './steepness-common-legend.component';

describe('SteepnessCommonLegendComponent', () => {
  let fixture: ComponentFixture<SteepnessCommonLegendComponent>;
  let modal: { present: () => Promise<void> };

  beforeEach(() => {
    modal = { present: vi.fn(async () => undefined) };
    TestBed.configureTestingModule({
      imports: [SteepnessCommonLegendComponent],
      providers: [
        provideTranslateService(),
        provideMock(ModalController, { create: vi.fn(async () => modal as HTMLIonModalElement) }),
      ],
    });
    fixture = TestBed.createComponent(SteepnessCommonLegendComponent);
  });

  it('shows the 27-30 degree row by default', async () => {
    await fixture.whenStable();

    expect(fixture.nativeElement.textContent).toContain('27-30');
    expect(fixture.nativeElement.textContent).toContain('30-35');
  });

  it('hides the 27-30 degree row when show27to30 is false', async () => {
    fixture.componentRef.setInput('show27to30', false);
    await fixture.whenStable();

    expect(fixture.nativeElement.textContent).not.toContain('27-30');
    expect(fixture.nativeElement.textContent).toContain('30-35');
  });

  it('opens the support map info modal from the read more button', async () => {
    await fixture.whenStable();

    fixture.nativeElement.querySelector('ion-button').click();
    await fixture.whenStable();

    expect(injectMock(ModalController).create).toHaveBeenCalledExactlyOnceWith({ component: SupportMapInfoPage });
    expect(modal.present).toHaveBeenCalledOnce();
  });
});
