import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { NEVER, firstValueFrom, of, throwError } from 'rxjs';
import { KdvService } from './kdv.service';
import { KdvElementsService } from 'src/app/modules/common-regobs-api/services';
import { DatabaseService } from 'src/app/core/services/database/database.service';
import { UserSettingService } from 'src/app/core/services/user-setting/user-setting.service';
import { AppMode, LangKey } from 'src/app/modules/common-core/models';
import { provideTestLogger } from 'src/testing/test-logging';
import { provideFakeDatabase } from 'src/testing/fake-database';
import { injectMock, provideMock } from 'src/testing/provide-mock';
import { OfflineSyncMeta } from '../../models/offline-sync-meta.interface';
import { KdvElementsResponseDto } from 'src/app/modules/common-regobs-api/models';
import version from 'src/environments/version.json';

const DB_KEY = 'kdvelements.PROD.1';

const freshApiData: KdvElementsResponseDto = {
  KdvRepositories: { Snow_AvalancheKDV: [{ Id: 1, Name: 'Fresh from API', Description: '' }] },
  ViewRepositories: {},
};

const fallbackAssetData: KdvElementsResponseDto = {
  KdvRepositories: { Snow_AvalancheKDV: [{ Id: 1, Name: 'From assets', Description: '' }] },
  ViewRepositories: {},
};

function cachedData(appVersion: string | undefined): OfflineSyncMeta<KdvElementsResponseDto> {
  return {
    id: `${LangKey.nb}`,
    lastUpdated: Math.floor(Date.now() / 1000) - 60, // innenfor cache-alderen
    appVersion,
    data: {
      KdvRepositories: { Snow_AvalancheKDV: [{ Id: 1, Name: 'Old cached', Description: '' }] },
      ViewRepositories: {},
    },
  };
}

describe('KdvService', () => {
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTestLogger(),
        provideFakeDatabase(),
        provideMock(KdvElementsService, { KdvElementsGetKdvs: vi.fn() }),
        provideMock(UserSettingService, { language$: of(LangKey.nb), appMode$: of(AppMode.Prod) }),
      ],
    });
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  const seedDatabase = (data: OfflineSyncMeta<KdvElementsResponseDto>) =>
    TestBed.inject(DatabaseService).set(DB_KEY, data);

  describe('update()', () => {
    it('setter isUpdating$ tilbake til false når API-kallet lykkes', async () => {
      injectMock(KdvElementsService).KdvElementsGetKdvs.mockReturnValue(of(freshApiData));
      const service = TestBed.inject(KdvService);
      const values: boolean[] = [];
      service.isUpdating$.subscribe((v) => values.push(v));

      await expect(firstValueFrom(service.update())).resolves.toBe(true);

      expect(values).toEqual([false, true, false]);
    });

    it('setter isUpdating$ tilbake til false når API-kallet feiler', async () => {
      injectMock(KdvElementsService).KdvElementsGetKdvs.mockReturnValue(throwError(() => new Error('Network error')));
      const service = TestBed.inject(KdvService);
      const values: boolean[] = [];
      service.isUpdating$.subscribe((v) => values.push(v));

      await expect(firstValueFrom(service.update())).resolves.toBe(false);

      expect(values).toEqual([false, true, false]);
    });
  });

  describe('cache-invalidering ved ny appversjon', () => {
    it('henter data fra API når cachet data har gammel appVersion', async () => {
      await seedDatabase(cachedData('4.0.0'));
      injectMock(KdvElementsService).KdvElementsGetKdvs.mockReturnValue(of(freshApiData));

      const result = await firstValueFrom(TestBed.inject(KdvService).data$);

      expect(result).toEqual(freshApiData);
    });

    it('bruker fallback assets når cachet data har gammel appVersion og API feiler', async () => {
      vi.useFakeTimers();
      await seedDatabase(cachedData('4.0.0'));
      injectMock(KdvElementsService).KdvElementsGetKdvs.mockReturnValue(NEVER);

      const result = firstValueFrom(TestBed.inject(KdvService).data$);
      await vi.advanceTimersByTimeAsync(2001); // API-kallet får timeout

      // Cachen er ugyldig, så tjenesten faller tilbake til filene i assets
      httpTesting.expectOne('/assets/json/kdvelements.nb.json').flush(fallbackAssetData);
      await expect(result).resolves.toEqual(fallbackAssetData);
    });

    it('returnerer cachet data direkte når appVersion matcher', async () => {
      const validCache = cachedData(version.version);
      await seedDatabase(validCache);

      const result = await firstValueFrom(TestBed.inject(KdvService).data$);

      expect(result).toEqual(validCache.data);
      expect(injectMock(KdvElementsService).KdvElementsGetKdvs).not.toHaveBeenCalled();
    });

    it('henter fra API når cachet data mangler appVersion (eldre cache-format)', async () => {
      await seedDatabase(cachedData(undefined));
      injectMock(KdvElementsService).KdvElementsGetKdvs.mockReturnValue(of(freshApiData));

      const result = await firstValueFrom(TestBed.inject(KdvService).data$);

      expect(result).toEqual(freshApiData);
    });
  });
});
