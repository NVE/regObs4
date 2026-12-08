import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { GeoHazard } from 'src/app/modules/common-core/models';
import { injectMock, provideMock } from 'src/testing/provide-mock';
import { GeoHelperService } from '../../services/geo-helper/geo-helper.service';
import { GeoNameComponent } from './geo-name.component';

describe('GeoNameComponent', () => {
  let fixture: ComponentFixture<GeoNameComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [GeoNameComponent],
      providers: [provideMock(GeoHelperService, { getName$: vi.fn(() => of('Tromsø')) })],
    });
    fixture = TestBed.createComponent(GeoNameComponent);
    fixture.componentRef.setInput('geoHazards', [GeoHazard.Snow]);
  });

  it('shows the name from GeoHelperService', async () => {
    await fixture.whenStable();

    expect(fixture.nativeElement.textContent).toBe('Tromsø');
    expect(injectMock(GeoHelperService).getName$).toHaveBeenCalledOnce();
  });
});
