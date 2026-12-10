import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { BehaviorSubject, Subject } from 'rxjs';
import { UserSetting } from 'src/app/core/models/user-settings.model';
import { GeoPositionLog } from 'src/app/core/services/geo-position/geo-position-log.interface';
import { GeoPositionService } from 'src/app/core/services/geo-position/geo-position.service';
import { UserSettingService } from 'src/app/core/services/user-setting/user-setting.service';
import { provideMock } from 'src/testing/provide-mock';
import { GpsDebugComponent } from './gps-debug.component';

describe('GpsDebugComponent', () => {
  let fixture: ComponentFixture<GpsDebugComponent>;
  let userSetting$: BehaviorSubject<UserSetting>;
  let log$: Subject<GeoPositionLog>;

  beforeEach(() => {
    userSetting$ = new BehaviorSubject({ featureToggeGpsDebug: false } as UserSetting);
    log$ = new Subject();
    TestBed.configureTestingModule({
      imports: [GpsDebugComponent],
      providers: [
        provideTranslateService(),
        provideMock(UserSettingService, { userSetting$ }),
        provideMock(GeoPositionService, { log$ }),
      ],
    });
    fixture = TestBed.createComponent(GpsDebugComponent);
  });

  it('shows nothing when the GPS debug feature toggle is off', async () => {
    await fixture.whenStable();
    log$.next({ status: 'StartGpsTracking', timestamp: Date.now() } as GeoPositionLog);
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelector('.gpsLogPanel')).toBeNull();
  });

  it('shows the GPS log when the GPS debug feature toggle is on', async () => {
    userSetting$.next({ featureToggeGpsDebug: true } as UserSetting);
    await fixture.whenStable();

    log$.next({ status: 'StartGpsTracking', timestamp: Date.now() } as GeoPositionLog);
    await fixture.whenStable();

    const panel: HTMLElement = fixture.nativeElement.querySelector('.gpsLogPanel');
    expect(panel.textContent).toContain('StartGpsTracking');
    expect(panel.classList).toContain('tracking');
  });
});
