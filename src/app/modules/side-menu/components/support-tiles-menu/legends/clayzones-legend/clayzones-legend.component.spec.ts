import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { ClayzonesLegendComponent } from './clayzones-legend.component';

describe('ClayzonesLegendComponent', () => {
  let fixture: ComponentFixture<ClayzonesLegendComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ClayzonesLegendComponent],
      providers: [provideTranslateService()],
    });
    fixture = TestBed.createComponent(ClayzonesLegendComponent);
  });

  it('shows the description and the legend texts', async () => {
    await fixture.whenStable();

    const text = fixture.nativeElement.textContent;
    expect(text).toContain('SUPPORT_MAP.CLAY_MAP_DISCLAMER');
    expect(text).toContain('SUPPORT_MAP.CLAY_LEGEND_TEXT_1');
    expect(text).toContain('SUPPORT_MAP.CLAY_LEGEND_TEXT_7');
  });
});
