import { ComponentFixture, TestBed } from '@angular/core/testing';
import { GeoHazard } from 'src/app/modules/common-core/models';
import { GeoIconComponent } from './geo-icon.component';

describe('GeoIconComponent', () => {
  let fixture: ComponentFixture<GeoIconComponent>;
  const icon = (): HTMLIonIconElement => fixture.nativeElement.querySelector('ion-icon');

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [GeoIconComponent] });
    fixture = TestBed.createComponent(GeoIconComponent);
  });

  it('shows the snow icon with geo colours for snow', async () => {
    fixture.componentRef.setInput('geoHazards', [GeoHazard.Snow]);
    await fixture.whenStable();

    expect(icon().src).toBe('/assets/icon/snow.svg');
    expect([...icon().classList]).toEqual(expect.arrayContaining(['geo-color', 'snow']));
  });

  it('shows the combined icon for water and soil', async () => {
    fixture.componentRef.setInput('geoHazards', [GeoHazard.Water, GeoHazard.Soil]);
    await fixture.whenStable();

    expect(icon().src).toBe('/assets/icon/water_dirt.svg');
    expect(icon().classList).toContain('water-dirt');
  });

  it('leaves out geo colours when useGeoColors is false', async () => {
    fixture.componentRef.setInput('geoHazards', [GeoHazard.Snow]);
    fixture.componentRef.setInput('useGeoColors', false);
    await fixture.whenStable();

    expect(icon().classList).not.toContain('geo-color');
  });
});
