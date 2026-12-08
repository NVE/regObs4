import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { SupportTileLegendLoaderComponent } from './support-tile-legend-loader.component';

describe('SupportTileLegendLoaderComponent', () => {
  let fixture: ComponentFixture<SupportTileLegendLoaderComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [SupportTileLegendLoaderComponent],
      providers: [provideTranslateService()],
    });
    fixture = TestBed.createComponent(SupportTileLegendLoaderComponent);
  });

  // ViewContainerRef.createComponent setter legenden inn rett etter vertselementet, ikke inni det
  const loadedLegend = (): Element | null => fixture.nativeElement.nextElementSibling;

  it('loads the legend component for the given support tile', async () => {
    fixture.componentRef.setInput('name', 'clayzones');
    await fixture.whenStable();

    expect(loadedLegend()?.tagName).toBe('APP-CLAYZONES-LEGEND');
  });

  it('loads nothing for an unknown support tile', async () => {
    fixture.componentRef.setInput('name', 'unknown');
    await fixture.whenStable();

    expect(loadedLegend()).toBeNull();
  });
});
