import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideTestLogger } from 'src/testing/test-logging';
import { AvalancheRegionPolygons, AvalancheRegionPolygonsService } from './avalanche-region-polygons.service';

const URL = 'assets/json/avalanche-region-polygons.geojson';

const polygons: AvalancheRegionPolygons = { type: 'FeatureCollection', features: [] };

describe('AvalancheRegionPolygonsService', () => {
  let service: AvalancheRegionPolygonsService;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideTestLogger()],
    });
    service = TestBed.inject(AvalancheRegionPolygonsService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('fetches the polygon asset once, however many times it is loaded', async () => {
    const first = service.load();
    const second = service.load();

    httpTesting.expectOne(URL).flush(polygons);

    await expect(first).resolves.toEqual(polygons);
    await expect(second).resolves.toEqual(polygons);
    await expect(service.load()).resolves.toEqual(polygons);
  });

  it('fetches again after a failed request', async () => {
    const failed = service.load();
    httpTesting.expectOne(URL).flush('', { status: 500, statusText: 'Server Error' });
    await expect(failed).rejects.toThrow();

    const retried = service.load();
    httpTesting.expectOne(URL).flush(polygons);

    await expect(retried).resolves.toEqual(polygons);
  });
});
