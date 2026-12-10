import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';
import { KdvService } from 'src/app/modules/common-registration/registration.services';
import { SnowProfileEditModel } from 'src/app/modules/common-regobs-api';
import { provideMock } from 'src/testing/provide-mock';
import { SnowProfileComponent } from './snow-profile.component';

describe('SnowProfileComponent', () => {
  let component: SnowProfileComponent;
  let fixture: ComponentFixture<SnowProfileComponent>;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [SnowProfileComponent],
      providers: [
        provideTranslateService(),
        provideMock(KdvService, { getKdvRepositoryByKeyObservable: vi.fn(() => of([])) }),
      ],
    });
    fixture = TestBed.createComponent(SnowProfileComponent);
    fixture.componentRef.setInput('profile', {} as SnowProfileEditModel);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('renders the plot for an empty profile', () => {
    expect(fixture.nativeElement.querySelector('svg')).not.toBeNull();
  });

  it('groundSymbolY should be a number when profile has IsProfileToGround=true', async () => {
    fixture.componentRef.setInput('profile', {
      IsProfileToGround: true,
      StratProfile: { Layers: [] },
    } as SnowProfileEditModel);
    await fixture.whenStable();

    const y = component.groundSymbolY();
    expect(typeof y).toBe('number');
    expect(Number.isFinite(y)).toBe(true);
  });
});
