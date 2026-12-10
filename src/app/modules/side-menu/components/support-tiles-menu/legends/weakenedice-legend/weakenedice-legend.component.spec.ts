import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { WeakenediceLegendComponent } from './weakenedice-legend.component';

describe('WeakenediceLegendComponent', () => {
  let fixture: ComponentFixture<WeakenediceLegendComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [WeakenediceLegendComponent],
      providers: [provideTranslateService()],
    });
    fixture = TestBed.createComponent(WeakenediceLegendComponent);
  });

  it('shows the description and the legend texts', async () => {
    await fixture.whenStable();

    const text = fixture.nativeElement.textContent;
    expect(text).toContain('SUPPORT_MAP.ICE_MAP_DESCRIPTION');
    expect(text).toContain('SUPPORT_MAP.ICE_LEGEND_TEXT_1');
    expect(text).toContain('SUPPORT_MAP.ICE_LEGEND_TEXT_7');
  });
});
