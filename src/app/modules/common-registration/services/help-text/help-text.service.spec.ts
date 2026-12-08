import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { firstValueFrom, of } from 'rxjs';
import { DatabaseService } from 'src/app/core/services/database/database.service';
import { UserSettingService } from 'src/app/core/services/user-setting/user-setting.service';
import { AppMode, GeoHazard, LangKey } from 'src/app/modules/common-core/models';
import { HelptextDto } from 'src/app/modules/common-regobs-api/models';
import { HelptextService as HelpTextApiService } from 'src/app/modules/common-regobs-api/services';
import { provideFakeDatabase } from 'src/testing/fake-database';
import { provideMock } from 'src/testing/provide-mock';
import { provideTestLogger } from 'src/testing/test-logging';
import version from 'src/environments/version.json';
import { OfflineSyncMeta } from '../../models/offline-sync-meta.interface';
import { HelpTextService } from './help-text.service';

describe('HelpTextService', () => {
  let service: HelpTextService;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTestLogger(),
        provideFakeDatabase(),
        provideMock(HelpTextApiService),
        provideMock(UserSettingService, { language$: of(LangKey.nb), appMode$: of(AppMode.Prod) }),
      ],
    });
    const cached: OfflineSyncMeta<HelptextDto[]> = {
      id: `${LangKey.nb}`,
      lastUpdated: Math.floor(Date.now() / 1000),
      appVersion: version.version,
      data: [{ GeoHazardTID: GeoHazard.Snow, RegistrationTID: 13, Text: 'Hjelp for skredaktivitet' }],
    };
    await TestBed.inject(DatabaseService).set('helptexts.PROD.1', cached);
    service = TestBed.inject(HelpTextService);
  });

  it('finds the help text for a geohazard and registration type', async () => {
    await expect(firstValueFrom(service.getHelpTextObservable(GeoHazard.Snow, 13))).resolves.toBe(
      'Hjelp for skredaktivitet'
    );
    await expect(firstValueFrom(service.hasHelpTextObservable(GeoHazard.Snow, 13))).resolves.toBe(true);
  });

  it('has no help text for a registration type without one', async () => {
    await expect(firstValueFrom(service.getHelpTextObservable(GeoHazard.Ice, 13))).resolves.toBeUndefined();
    await expect(firstValueFrom(service.hasHelpTextObservable(GeoHazard.Ice, 13))).resolves.toBe(false);
  });
});
