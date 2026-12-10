import { TestBed } from '@angular/core/testing';
import { Capacitor } from '@capacitor/core';
import { Platform } from '@ionic/angular';
import { NEVER, Subject } from 'rxjs';
import { MyPageData } from 'src/app/modules/common-regobs-api/models';
import { injectMock, provideMock } from 'src/testing/provide-mock';
import { provideTestLogger } from 'src/testing/test-logging';
import { RegobsAuthService } from '../../../modules/auth/services/regobs-auth.service';
import { LoggingService } from '../../../modules/shared/services/logging/logging.service';
import { TripLoggerService } from '../trip-logger/trip-logger.service';
import { UserSettingService } from '../user-setting/user-setting.service';
import { WarningService } from '../warning/warning.service';
import { DataMarshallService } from './data-marshall.service';

describe('DataMarshallService.backgroundFetchUpdate', () => {
  let service: DataMarshallService;

  function setup(isNative: boolean) {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(isNative);
    TestBed.configureTestingModule({
      providers: [
        provideMock(WarningService, { updateWarnings: vi.fn(async () => undefined) }),
        provideMock(TripLoggerService, { cleanupOldLegacyTrip: vi.fn(async () => undefined) }),
        provideMock(UserSettingService),
        provideMock(RegobsAuthService),
        provideMock(Platform),
        provideTestLogger(),
      ],
    });
    service = TestBed.inject(DataMarshallService);
  }

  it('updates warnings and cleans up old trips on native', async () => {
    setup(true);
    await service.backgroundFetchUpdate();

    expect(injectMock(WarningService).updateWarnings).toHaveBeenCalledOnce();
    expect(injectMock(TripLoggerService).cleanupOldLegacyTrip).toHaveBeenCalledOnce();
  });

  // WarningService og regiondataene den har med seg skal ikke lastes ned på web
  it('only cleans up old trips on web', async () => {
    setup(false);
    await service.backgroundFetchUpdate();

    expect(injectMock(WarningService).updateWarnings).not.toHaveBeenCalled();
    expect(injectMock(TripLoggerService).cleanupOldLegacyTrip).toHaveBeenCalledOnce();
  });

  it('logs errors instead of rejecting', async () => {
    setup(true);
    const error = new Error('Database failure');
    injectMock(TripLoggerService).cleanupOldLegacyTrip.mockRejectedValue(error);
    const errorSpy = vi.spyOn(TestBed.inject(LoggingService), 'error');

    await expect(service.backgroundFetchUpdate()).resolves.toBeUndefined();
    expect(errorSpy).toHaveBeenCalledWith(error, 'DataMarshallService', expect.any(String));
  });
});

describe('DataMarshallService Sentry-bruker', () => {
  let service: DataMarshallService;
  let myPageData$: Subject<MyPageData | undefined>;

  beforeEach(() => {
    myPageData$ = new Subject<MyPageData | undefined>();

    TestBed.configureTestingModule({
      providers: [
        provideMock(WarningService),
        provideMock(TripLoggerService),
        provideMock(UserSettingService, { appModeLanguageAndCurrentGeoHazard$: NEVER, appMode$: NEVER }),
        provideMock(RegobsAuthService, { myPageData$ }),
        provideMock(Platform, { pause: new Subject<void>(), resume: new Subject<void>() }),
        provideTestLogger(),
      ],
    });
    service = TestBed.inject(DataMarshallService);
  });

  it('setter observatør-ID-en som bruker ved innlogging og fjerner den ved utlogging', () => {
    const setUserSpy = vi.spyOn(TestBed.inject(LoggingService), 'setUser');
    service.init();

    // Innlogget: Min side-data med observatør-ID
    myPageData$.next({ ObserverId: 1234 });
    expect(setUserSpy).toHaveBeenLastCalledWith(1234);

    // Utlogget: myPageData$ gir undefined
    myPageData$.next(undefined);
    expect(setUserSpy).toHaveBeenLastCalledWith(undefined);
    expect(setUserSpy).toHaveBeenCalledTimes(2);
  });
});
