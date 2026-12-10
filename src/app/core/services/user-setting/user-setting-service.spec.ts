import { Injectable } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { delay, firstValueFrom, Observable, of } from 'rxjs';
import { GeoHazard } from 'src/app/modules/common-core/models';
import { provideTestLogger } from 'src/testing/test-logging';
import type { Mock } from 'vitest';
import { UserSetting } from '../../models/user-settings.model';
import { UserSettingService } from './user-setting.service';

describe('UserSettingService', () => {
  let db: Partial<UserSetting>;
  let saveSpy: Mock<(userSetting: UserSetting) => Observable<UserSetting[]>>;

  // Lagringen ligger i protected metoder og ikke i en egen tjeneste, så vi overstyrer dem i en subklasse.
  @Injectable()
  class UserSettingServiceWithoutExternalDeps extends UserSettingService {
    protected override getUserSettingsFromDb(): Observable<UserSetting> {
      // Lesing av data tar 1 sek
      return of(db as UserSetting).pipe(delay(1000));
    }

    protected override parseUrlParameters(): { geoHazards: GeoHazard[] | null; daysBack: number | null } {
      return { geoHazards: null, daysBack: null };
    }

    protected override getDefaultUserSettings(): UserSetting {
      return {} as UserSetting;
    }

    protected override saveUserSettingsToDb(userSetting: UserSetting): Observable<UserSetting[]> {
      return saveSpy(userSetting);
    }
  }

  beforeEach(() => {
    db = { photographer: 'Hestejente3000' };
    saveSpy = vi.fn((userSetting) => {
      db = { ...userSetting };
      return of([db as UserSetting]);
    });
    // Før init(), slik at delay() i getUserSettingsFromDb bruker falske timere
    vi.useFakeTimers();
    TestBed.configureTestingModule({
      providers: [
        provideTranslateService(),
        provideTestLogger(),
        { provide: UserSettingService, useClass: UserSettingServiceWithoutExternalDeps },
      ],
    });
  });

  it('does not save an early update before the stored settings are read', async () => {
    const service = TestBed.inject(UserSettingService);
    service.init();
    service.updateUserSettings({ copyright: 'Kantkorn48' });

    // Lesing fra db tar 1 sek. Lagrer vi før det, overskriver vi lagrede innstillinger.
    await vi.advanceTimersByTimeAsync(300);
    expect(saveSpy).not.toHaveBeenCalled();
    expect(db).toEqual({ photographer: 'Hestejente3000' });

    await vi.advanceTimersByTimeAsync(1500);
    expect(saveSpy).toHaveBeenCalledOnce();
    expect(db).toEqual({ photographer: 'Hestejente3000', copyright: 'Kantkorn48' });
    await expect(firstValueFrom(service.userSetting$)).resolves.toEqual({
      photographer: 'Hestejente3000',
      copyright: 'Kantkorn48',
    });
  });

  it('falls back to the last valid daysBack option when the stored value is no longer valid', async () => {
    // Gyldige valg for is i settings.ts er [0, 1, 2, 3, 7, 14], så 28 er ikke lenger gyldig
    db = {
      currentGeoHazard: [GeoHazard.Ice],
      observationDaysBack: [
        { geoHazard: GeoHazard.Ice, daysBack: 28 },
        { geoHazard: GeoHazard.Snow, daysBack: 7 },
      ],
    };
    const service = TestBed.inject(UserSettingService);
    service.init();

    await vi.advanceTimersByTimeAsync(1500);

    await expect(firstValueFrom(service.daysBackForCurrentGeoHazard$)).resolves.toBe(14);
  });

  it('keeps the stored daysBack when it is still a valid option', async () => {
    db = {
      currentGeoHazard: [GeoHazard.Snow],
      observationDaysBack: [{ geoHazard: GeoHazard.Snow, daysBack: 7 }],
    };
    const service = TestBed.inject(UserSettingService);
    service.init();

    await vi.advanceTimersByTimeAsync(1500);

    await expect(firstValueFrom(service.daysBackForCurrentGeoHazard$)).resolves.toBe(7);
  });
});
