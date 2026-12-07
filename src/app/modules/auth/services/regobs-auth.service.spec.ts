import { HttpErrorResponse, provideHttpClient, withXhr } from '@angular/common/http';
import { fakeAsync, flush, TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { AuthorizationServiceConfiguration, Requestor, StorageBackend, TokenResponseJson } from '@openid/appauth';
import { provideTestLogger } from '../../shared/services/logging/test-logging.service';
import { RegobsAuthService, TOKEN_RESPONSE_FULL_KEY, TOKEN_RESPONSE_KEY } from './regobs-auth.service';
import { AuthService, Browser, DefaultBrowser } from 'ionic-appauth';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { httpFactory } from '../factories/http-factory';
import { TokenResponseFullJson } from './token-response-full';
import { firstValueFrom, Subject } from 'rxjs';
import { RegobsAuthServiceOverride } from './regobs-auth-service-override';
import { inject } from '@angular/core';
import { NetworkStatusService } from 'src/app/core/services/network-status/network-status.service';
import { LoggingService } from '../../shared/services/logging/logging.service';
import { LogLevel } from '../../shared/services/logging/log-level.model';

const TOKEN_INFO = { email: 'test@test.no' };
const TOKEN = `test.${btoa(JSON.stringify(TOKEN_INFO))}`;
const TOKEN_RESPONSE: Partial<TokenResponseJson> = {
  id_token: TOKEN,
  refresh_token: TOKEN,
  scope: 'offline_access openid',
  // NB! I Response fra b2c er token_type Bearer med stor B
  token_type: 'bearer',
  // Use current time so token appears fresh. A stale issued_at triggers
  // initRefreshTokenOnStartup() which fetches OpenID config and logs
  // "Unable To Obtain Server Configuration" errors during tests.
  issued_at: Math.floor(Date.now() / 1000),
};
const TOKEN_RESPONSE_FULL: Partial<TokenResponseFullJson> = {
  id_token: TOKEN,
  // NB! I Response fra b2c er token_type Bearer med stor B
  token_type: 'bearer',
  // "not_before": 1764688915,
  // "id_token_expires_in": 86400,
  // "profile_info": "profileInfoTest",
  scope: 'offline_access openid',
  refresh_token: TOKEN,
  refresh_token_expires_in: 1182,
};

class InMemoryStorageBackend extends StorageBackend {
  db: Record<string, string> = {};

  override async getItem(name: string): Promise<string | null> {
    return this.db[name];
  }
  override async removeItem(name: string): Promise<void> {
    delete this.db[name];
  }
  override async clear(): Promise<void> {
    this.db = {};
  }
  override async setItem(name: string, value: string): Promise<void> {
    this.db[name] = value;
  }
}

const authTestProviders = (tokenResponse: Partial<TokenResponseJson>) => [
  provideHttpClient(withXhr()),
  provideHttpClientTesting(),
  provideTranslateService(),
  provideTestLogger(),
  {
    provide: StorageBackend,
    useFactory: () => {
      const storage = new InMemoryStorageBackend();
      storage.db[TOKEN_RESPONSE_KEY] = JSON.stringify(tokenResponse);
      storage.db[TOKEN_RESPONSE_FULL_KEY] = JSON.stringify(TOKEN_RESPONSE_FULL);
      return storage;
    },
  },
  {
    provide: Browser,
    useClass: DefaultBrowser,
  },
  {
    // Requestor håndterer http kall på vegne av openId app auth
    provide: Requestor,
    useFactory: httpFactory,
  },
  {
    // authFactory initialiserer RegobsAuthServiceOverride over Ionic App Auth sin Auth Service
    provide: AuthService,
    useFactory: () => {
      const browser = inject(Browser);
      const storage = inject(StorageBackend);
      const requestor = inject(Requestor);
      const service = new RegobsAuthServiceOverride(browser, storage, requestor);
      service.authConfig = {
        server_host: '/test',
        client_id: 'test-client-id',
        redirect_url: '',
        end_session_redirect_url: '',
        scopes: '',
        pkce: true,
      };
      return service;
    },
  },
  // NB! ApiInterceptor kjøres ikke i testene nå, prøver å ikke involvere mer enn nødvendig i testene
  // { provide: HTTP_INTERCEPTORS, useClass: ApiInterceptor, multi: true },
  // For å få interceptoren til å brukes i testene må denne også oppdateres:
  // provideHttpClient(withInterceptorsFromDi())
];

describe('RegobsAuthService', () => {
  let service: RegobsAuthService;
  let authService: AuthService;
  let httpTesting: HttpTestingController;
  let storage: StorageBackend;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: authTestProviders(TOKEN_RESPONSE),
    });
    service = TestBed.inject(RegobsAuthService);
    authService = TestBed.inject(AuthService);
    httpTesting = TestBed.inject(HttpTestingController);
    storage = TestBed.inject(StorageBackend);
  });

  beforeEach(async () => {
    // Dette skjer i AppComponent i appen
    await authService.init();
  });

  it('token age check should work', () => {
    const nowInSeconds = Date.now() / 1000;
    const tokenIssuedAt = nowInSeconds - 300; //5 minutes ago
    expect(service.isTokenOlderThan(tokenIssuedAt, 0)).toBeTrue();
    expect(service.isTokenOlderThan(tokenIssuedAt, 60)).toBeTrue();
    expect(service.isTokenOlderThan(tokenIssuedAt, 600)).toBeFalse();
  });

  it('auth service has token on startup', async () => {
    const token = await firstValueFrom(authService.token$);
    expect(token.idToken).toBe(TOKEN_RESPONSE.id_token);
  });

  it('has loggedInUser$ on startup', async () => {
    const loggedInUser = await firstValueFrom(service.loggedInUser$);
    expect(loggedInUser.email).toBe(TOKEN_INFO.email);
  });

  it('http response 401 during tokenRefresh resets token', fakeAsync(async () => {
    // Returner testconfig for get authService.configuration
    spyOnProperty(authService, 'configuration', 'get').and.callFake(
      async () =>
        new AuthorizationServiceConfiguration({
          authorization_endpoint: '',
          token_endpoint: `/token`,
          revocation_endpoint: '',
        })
    );

    const refreshTokenPromise = service.refreshToken();

    // OpenId AppAuth bruker nok noe async håndtering av token henting som krever at vi avanserer tiden
    // for å få API-kallet til å kjøre.
    flush();

    // Simuler at /token-kallet gir status 401
    httpTesting.expectOne('/token').flush({}, { status: 401, statusText: 'Unauthorized' });

    // Vent på refreshToken
    await expectAsync(refreshTokenPromise).toBeRejected();

    // Sjekk at alle relevante token-håndterings-ting er nullstilt
    expect(await storage.getItem(TOKEN_RESPONSE_KEY)).toBe(undefined);
    expect(await firstValueFrom(authService.isAuthenticated$)).toBe(false);
    expect(await firstValueFrom(authService.token$)).toBe(undefined);
    const user = await firstValueFrom(service.loggedInUser$);
    expect(user.isLoggedIn).toBe(false);
  }));

  it('myPageData$ fortsetter etter en feilet henting og logger feilen som info', async () => {
    const logSpy = spyOn(TestBed.inject(LoggingService), 'log');
    const errorSpy = spyOn(TestBed.inject(LoggingService), 'error');
    const values: unknown[] = [];
    const subscription = service.myPageData$.subscribe((myPageData) => values.push(myPageData));
    const isMyPageRequest = (req: { url: string }) => req.url.endsWith('/Account/Mypage');

    // Første henting feiler uten svar fra serveren (f.eks. uten nett)
    await new Promise((resolve) => setTimeout(resolve));
    httpTesting.expectOne(isMyPageRequest).error(new ProgressEvent('error'), { status: 0 });

    expect(values).toEqual([undefined]);
    expect(logSpy).toHaveBeenCalledWith(
      jasmine.any(String),
      jasmine.any(HttpErrorResponse),
      LogLevel.Info,
      jasmine.any(String)
    );
    expect(errorSpy).not.toHaveBeenCalled();

    // Strømmen lever fortsatt, så en ny henting gir data
    service.refreshMyPageData$.next();
    await new Promise((resolve) => setTimeout(resolve));
    httpTesting.expectOne(isMyPageRequest).flush({ ObserverId: 1234 });

    expect(values).toEqual([undefined, jasmine.objectContaining({ ObserverId: 1234 })]);
    subscription.unsubscribe();
  });

  it('failing to fetch b2c config should not reset token', async () => {
    // Trigg token refresh som igjen trigger henting av config
    const refreshTokenPromise = service.refreshToken();

    // Simuler nettverksfeil under henting av config. Dette fungerer litt som å hente config uten nett, feks.
    const reqs = httpTesting.match('/test/.well-known/openid-configuration');
    for (const req of reqs) {
      req.error(new ProgressEvent('network error!'));
    }

    await expectAsync(refreshTokenPromise).toBeRejected();

    // Sjekk at innlogging fortsatt er gyldig
    expect(await storage.getItem(TOKEN_RESPONSE_KEY)).toBeDefined();
    expect(await firstValueFrom(authService.isAuthenticated$)).toBe(true);
    const token = await firstValueFrom(authService.token$);
    expect(token.idToken).toBe(TOKEN);
    const user = await firstValueFrom(service.loggedInUser$);
    expect(user.isLoggedIn).toBe(true);
  });
});

describe('RegobsAuthService token refresh on startup', () => {
  let service: RegobsAuthService;
  let authService: AuthService;
  let httpTesting: HttpTestingController;
  let storage: StorageBackend;
  let logger: LoggingService;
  let connected$: Subject<boolean>;

  beforeEach(async () => {
    connected$ = new Subject<boolean>();
    TestBed.configureTestingModule({
      providers: [
        // Token utstedt for mer enn 5 minutter siden, så appen vil fornye det når vi er på nett
        authTestProviders({ ...TOKEN_RESPONSE, issued_at: Math.floor(Date.now() / 1000) - 3600 }),
        { provide: NetworkStatusService, useValue: { connected$ } },
      ],
    });
    service = TestBed.inject(RegobsAuthService);
    authService = TestBed.inject(AuthService);
    httpTesting = TestBed.inject(HttpTestingController);
    storage = TestBed.inject(StorageBackend);
    logger = TestBed.inject(LoggingService);

    // Dette skjer i AppComponent i appen
    await authService.init();
  });

  it('logs out and logs a warning when refresh fails with HTTP 400 (expired grant)', fakeAsync(async () => {
    spyOnProperty(authService, 'configuration', 'get').and.callFake(
      async () =>
        new AuthorizationServiceConfiguration({
          authorization_endpoint: '',
          token_endpoint: `/token`,
          revocation_endpoint: '',
        })
    );
    const logSpy = spyOn(logger, 'log');
    const errorSpy = spyOn(logger, 'error');

    // Vi kommer på nett, og appen prøver å fornye det gamle tokenet
    connected$.next(true);
    flush();

    // B2C svarer at refresh token er utløpt
    httpTesting
      .expectOne('/token')
      .flush(
        { error: 'invalid_grant', error_description: 'AADB2C90080: The provided grant has expired.' },
        { status: 400, statusText: 'Bad Request' }
      );
    flush();

    expect(logSpy).toHaveBeenCalledWith(
      jasmine.any(String),
      jasmine.any(HttpErrorResponse),
      LogLevel.Warning,
      jasmine.any(String)
    );
    expect(errorSpy).not.toHaveBeenCalled();

    expect(await storage.getItem(TOKEN_RESPONSE_KEY)).toBe(undefined);
    const user = await firstValueFrom(service.loggedInUser$);
    expect(user.isLoggedIn).toBe(false);
  }));
});
