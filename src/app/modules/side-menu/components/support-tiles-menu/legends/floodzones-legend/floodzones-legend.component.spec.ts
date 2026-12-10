import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { FloodzonesLegendComponent } from './floodzones-legend.component';

describe('FloodzonesLegendComponent', () => {
  let fixture: ComponentFixture<FloodzonesLegendComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [FloodzonesLegendComponent],
      providers: [provideTranslateService()],
    });
    fixture = TestBed.createComponent(FloodzonesLegendComponent);
  });

  it('shows the description and the legend texts', async () => {
    await fixture.whenStable();

    const text = fixture.nativeElement.textContent;
    expect(text).toContain('SUPPORT_MAP.FLOOD_MAP_DISCLAMER');
    expect(text).toContain('SUPPORT_MAP.FLOOD_LEGEND_TEXT_1');
    expect(text).toContain('SUPPORT_MAP.FLOOD_LEGEND_TEXT_1000_CLIMATE');
  });
});
