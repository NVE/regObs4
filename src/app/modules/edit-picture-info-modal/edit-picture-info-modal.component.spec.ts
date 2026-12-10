import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ModalController } from '@ionic/angular';
import { provideTranslateService } from '@ngx-translate/core';
import { injectMock, provideMock } from 'src/testing/provide-mock';
import { EditPictureInfoModalComponent } from './edit-picture-info-modal.component';

describe('EditPictureInfoModalComponent', () => {
  let fixture: ComponentFixture<EditPictureInfoModalComponent>;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [EditPictureInfoModalComponent],
      providers: [provideTranslateService(), provideMock(ModalController, { dismiss: vi.fn(async () => true) })],
    });
    fixture = TestBed.createComponent(EditPictureInfoModalComponent);
    fixture.componentRef.setInput('copyright', '  NVE ');
    fixture.componentRef.setInput('photographer', ' Ola Nordmann  ');
    await fixture.whenStable();
  });

  it('dismisses with the trimmed copyright and photographer when saved', () => {
    fixture.nativeElement.querySelector('.saveButton').click();

    expect(injectMock(ModalController).dismiss).toHaveBeenCalledExactlyOnceWith({
      copyright: 'NVE',
      photographer: 'Ola Nordmann',
    });
  });

  it('dismisses without data when closed', () => {
    fixture.nativeElement.querySelector('ion-buttons ion-button').click();

    expect(injectMock(ModalController).dismiss).toHaveBeenCalledExactlyOnceWith();
  });
});
