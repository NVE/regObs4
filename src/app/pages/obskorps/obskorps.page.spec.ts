import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AlertController } from '@ionic/angular';
import { provideTranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';
import { TripLoggerService } from 'src/app/core/services/trip-logger/trip-logger.service';
import { UserSettingService } from 'src/app/core/services/user-setting/user-setting.service';
import { RegobsAuthService } from 'src/app/modules/auth/services/regobs-auth.service';
import { AppMode } from 'src/app/modules/common-core/models';
import { MyPageData } from 'src/app/modules/common-regobs-api';
import { LoggedInUser } from 'src/app/modules/login/models/logged-in-user.model';
import { provideMock } from 'src/testing/provide-mock';
import { provideTestLogger } from 'src/testing/test-logging';
import { ObskorpsPage } from './obskorps.page';

describe('ObskorpsPage', () => {
  let fixture: ComponentFixture<ObskorpsPage>;

  const createPage = (loggedInUser: LoggedInUser, myPageData?: MyPageData) => {
    TestBed.configureTestingModule({
      imports: [ObskorpsPage],
      providers: [
        provideMock(RegobsAuthService, { loggedInUser$: of(loggedInUser), myPageData$: of(myPageData) }),
        provideMock(UserSettingService, { appMode$: of(AppMode.Test) }),
        // Headeren bruker TripLoggerService, som leser fra NanoSql
        provideMock(TripLoggerService, { isTripRunning$: of(false) }),
        provideMock(AlertController),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTestLogger(),
        provideTranslateService(),
        provideRouter([]),
      ],
    });
    fixture = TestBed.createComponent(ObskorpsPage);
  };

  const text = (): string => fixture.nativeElement.textContent;

  it('asks the user to log in when logged out', async () => {
    createPage({ isLoggedIn: false });
    await fixture.whenStable();

    expect(text()).toContain('Du må logge inn for å lage rapporter');
  });

  it('tells a logged-in user without a report role that they have no access', async () => {
    createPage({ isLoggedIn: true }, { Roles: [] });
    await fixture.whenStable();

    expect(text()).toContain('Du har ikke tilgang til å lage rapporter');
  });

  it('offers only the observer report to ObsKorps members', async () => {
    createPage({ isLoggedIn: true }, { Roles: ['regobs_ObsKorps'], ObserverId: 1234 });
    await fixture.whenStable();

    expect(text()).toContain('Lag observatørrapport');
    expect(text()).not.toContain('Lag grupperapport');
  });

  it('offers both reports to users with the ObservatorRapporter role', async () => {
    createPage({ isLoggedIn: true }, { Roles: ['regobs_ObservatorRapporter'] });
    await fixture.whenStable();

    expect(text()).toContain('Lag observatørrapport');
    expect(text()).toContain('Lag grupperapport');
  });
});
