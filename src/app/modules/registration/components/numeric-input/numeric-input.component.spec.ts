import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ModalController } from '@ionic/angular';
import { provideTranslateService } from '@ngx-translate/core';
import { injectMock, provideMock } from 'src/testing/provide-mock';
import { NumericInputComponent } from './numeric-input.component';

describe('NumericInputComponent', () => {
  let component: NumericInputComponent;
  let fixture: ComponentFixture<NumericInputComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [NumericInputComponent],
      providers: [provideTranslateService(), provideMock(ModalController, { create: vi.fn() })],
    });
    fixture = TestBed.createComponent(NumericInputComponent);
    component = fixture.componentInstance;
  });

  it('displayValue should handle null values', () => {
    fixture.componentRef.setInput('value', undefined);
    expect(component.displayValue()).toBeUndefined();

    fixture.componentRef.setInput('value', null);
    expect(component.displayValue()).toBeUndefined();

    fixture.componentRef.setInput('value', 0);
    expect(component.displayValue()).toEqual('0');

    fixture.componentRef.setInput('value', 0);
    fixture.componentRef.setInput('convertRatio', 10);
    expect(component.displayValue()).toEqual('0');
    fixture.componentRef.setInput('value', 1);
    expect(component.displayValue()).toEqual('10');
  });

  it('converts the value picked in the modal back with convertRatio', async () => {
    const modal = {
      present: vi.fn(async () => undefined),
      onDidDismiss: vi.fn(async () => ({ data: { ok: true, value: 25 } })),
    };
    injectMock(ModalController).create.mockResolvedValue(modal as unknown as HTMLIonModalElement);
    fixture.componentRef.setInput('value', 1);
    fixture.componentRef.setInput('convertRatio', 100);

    await component.openPicker();

    expect(injectMock(ModalController).create).toHaveBeenCalledWith(
      expect.objectContaining({ componentProps: expect.objectContaining({ value: 100 }) })
    );
    expect(component.value()).toBe(0.25);
  });
});
