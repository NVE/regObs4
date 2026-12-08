import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { inject } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { AuthorizationServiceConfiguration, Requestor, StorageBackend, TokenResponseJson } from '@openid/appauth';
import { AuthService, Browser, DefaultBrowser } from 'ionic-appauth';
import { firstValueFrom, of, Subject } from 'rxjs';
import { NetworkStatusService } from 'src/app/core/services/network-status/network-status.service';
import { UserSettingService } from 'src/app/core/services/user-setting/user-setting.service';
import { AppMode } from 'src/app/modules/common-core/models';
import { provideMock } from 'src/testing/provide-mock';
import { provideTestLogger } from 'src/testing/test-logging';
import { LogLevel } from '../../shared/services/logging/log-level.model';
import { LoggingService } from '../../shared/services/logging/logging.service';
import { httpFactory } from '../factories/http-factory';
import { RegobsAuthServiceOverride } from './regobs-auth-service-override';
import { RegobsAuthService, TOKEN_RESPONSE_FULL_KEY, TOKEN_RESPONSE_KEY } from './regobs-auth.service';
import { TokenResponseFullJson } from './token-response-full';

const TOKEN_INFO = { email: 'test@test.no' };
const TOKEN = `test.${btoa(JSON.stringify(TOKEN_INFO))}`;
const TOKEN_RESPONSE: Partial<TokenResponseJson> = {
  id_token: TOKEN,
  refresh_token: TOKEN,
  scope: 'offline_access openid',
  // NB! I Response fra b2c er token_type Bearer med stor B
  token_type: 'bearer',
  // Ferskt token, så appen ikke prøver å fornye det ved oppstart
  issued_at: Math.floor(Date.now() / 1000),
};
const TOKEN_RESPONSE_FULL: Partial<TokenResponseFullJson> = {
  id_token: TOKEN,
  // NB! I Response fra b2c er token_type Bearer med stor B
  token_type: 'bearer',
  scope: 'offline_access openid',
  refresh_token: TOKEN,
  refresh_token_expires_in: 1182,
};

const TEST_AUTH_CONFIGURATION = new AuthorizationServiceConfiguration({
  authorization_endpoint: '',
  token_endpoint: '/token',
  revocation_endpoint: '',
});

class InMemoryStorageBackend extends StorageBackend {
  private items = new Map<string, string>();

  override async getItem(name: string): Promise<string | null> {
    return this.items.get(name) ?? null;
  }
  override async removeItem(name: string): Promise<void> {
    this.items.delete(name);
  }
  override async clear(): Promise<void> {
    this.items.clear();
  }
  override async setItem(name: string, value: string): Promise<void> {
    this.items.set(name, value);
  }
}

const authTestProviders = (tokenResponse: Partial<TokenResponseJson>, connected$: Subject<boolean>) => [
  provideHttpClient(),
  provideHttpClientTesting(),
  provideTranslateService(),
  provideTestLogger(),
  provideMock(UserSettingService, { appMode$: of(AppMode.Test) }),
  provideMock(NetworkStatusService, { connected$ }),
  {
    provide: StorageBackend,
    useFactory: () => {
      const storage = new InMemoryStorageBackend();
      void storage.setItem(TOKEN_RESPONSE_KEY, JSON.stringify(tokenResponse));
      void storage.setItem(TOKEN_RESPONSE_FULL_KEY, JSON.stringify(TOKEN_RESPONSE_FULL));
      return storage;
    },
  },
  { provide: Browser, useClass: DefaultBrowser },
  // Requestor gjør http-kall for openid appauth, her mot HttpTestingController
  { provide: Requestor, useFactory: httpFactory },
  {
    // Samme oppsett som authFactory i appen, med testkonfigurasjon
    provide: AuthService,
    useFactory: () => {
      const service = new RegobsAuthServiceOverride(inject(Browser), inject(StorageBackend), inject(Requestor));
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
];

// TODO(vitest): Builderen ser bort fra "browser"-feltet, så ionic-appauth får Node-versjonen av uuid
// (crypto.randomFillSync finnes ikke i nettleseren). Fjern skip når vitest-base.config.mts har et uuid-alias.
describe.skip('RegobsAuthService', () => {
  describe('with a fresh token', () => {
    let service: RegobsAuthService;
    let authService: AuthService;
    let httpTesting: HttpTestingController;
    let storage: StorageBackend;

    beforeEach(async () => {
      TestBed.configureTestingModule({ providers: authTestProviders(TOKEN_RESPONSE, new Subject<boolean>()) });
      service = TestBed.inject(RegobsAuthService);
      authService = TestBed.inject(AuthService);
      httpTesting = TestBed.inject(HttpTestingController);
      storage = TestBed.inject(StorageBackend);

      // Dette skjer i AppComponent i appen
      await authService.init();
    });

    afterEach(() => {
      httpTesting.verify();
    });

    it('isTokenOlderThan compares the token age with the given number of seconds', () => {
      const fiveMinutesAgo = Date.now() / 1000 - 300;

      expect(service.isTokenOlderThan(fiveMinutesAgo, 0)).toBe(true);
      expect(service.isTokenOlderThan(fiveMinutesAgo, 60)).toBe(true);
      expect(service.isTokenOlderThan(fiveMinutesAgo, 600)).toBe(false);
    });

    it('has the stored token on startup', async () => {
      const token = await firstValueFrom(authService.token$);

      expect(token.idToken).toBe(TOKEN);
    });

    it('has the logged-in user from the token on startup', async () => {
      const loggedInUser = await firstValueFrom(service.loggedInUser$);

      expect(loggedInUser.email).toBe(TOKEN_INFO.email);
    });

    it('logs out when the token refresh gets HTTP 401', async () => {
      vi.spyOn(authService, 'configuration', 'get').mockResolvedValue(TEST_AUTH_CONFIGURATION);

      const refreshTokenPromise = service.refreshToken();
      // openid appauth sender /token-kallet asynkront, så vi venter til det er gjort
      const tokenRequest = await vi.waitFor(() => httpTesting.expectOne('/token'));
      tokenRequest.flush({}, { status: 401, statusText: 'Unauthorized' });

      await expect(refreshTokenPromise).rejects.toThrow();
      await expect(storage.getItem(TOKEN_RESPONSE_KEY)).resolves.toBeNull();
      await expect(firstValueFrom(authService.isAuthenticated$)).resolves.toBe(false);
      await expect(firstValueFrom(authService.token$)).resolves.toBeUndefined();
      await expect(firstValueFrom(service.loggedInUser$)).resolves.toEqual(
        expect.objectContaining({ isLoggedIn: false })
      );
    });

    it('keeps myPageData$ alive after a failed fetch and logs the failure as info', async () => {
      const logSpy = vi.spyOn(TestBed.inject(LoggingService), 'log');
      const values: unknown[] = [];
      const subscription = service.myPageData$.subscribe((myPageData) => values.push(myPageData));
      const isMyPageRequest = (req: { url: string }) => req.url.endsWith('/Account/Mypage');

      // Første henting feiler uten svar fra serveren (f.eks. uten nett)
      const failingRequest = await vi.waitFor(() => httpTesting.expectOne(isMyPageRequest));
      failingRequest.error(new ProgressEvent('error'), { status: 0 });

      await vi.waitFor(() => expect(values).toEqual([undefined]));
      expect(logSpy).toHaveBeenCalledWith(
        'Could not fetch my page data',
        expect.any(HttpErrorResponse),
        LogLevel.Info,
        expect.any(String)
      );

      service.refreshMyPageData$.next();
      const request = await vi.waitFor(() => httpTesting.expectOne(isMyPageRequest));
      request.flush({ ObserverId: 1234 });

      await vi.waitFor(() => expect(values).toEqual([undefined, expect.objectContaining({ ObserverId: 1234 })]));
      subscription.unsubscribe();
    });

    it('keeps the user logged in when the B2C configuration cannot be fetched', async () => {
      const refreshTokenPromise = service.refreshToken();

      // Nettverksfeil ved henting av config, som når appen er uten nett
      const configRequest = await vi.waitFor(() => httpTesting.expectOne('/test/.well-known/openid-configuration'));
      configRequest.error(new ProgressEvent('network error!'));

      await expect(refreshTokenPromise).rejects.toThrow();
      await expect(storage.getItem(TOKEN_RESPONSE_KEY)).resolves.not.toBeNull();
      await expect(firstValueFrom(authService.isAuthenticated$)).resolves.toBe(true);
      const token = await firstValueFrom(authService.token$);
      expect(token.idToken).toBe(TOKEN);
      await expect(firstValueFrom(service.loggedInUser$)).resolves.toEqual(
        expect.objectContaining({ isLoggedIn: true })
      );
    });
  });

  describe('token refresh on startup', () => {
    let service: RegobsAuthService;
    let authService: AuthService;
    let httpTesting: HttpTestingController;
    let storage: StorageBackend;
    let connected$: Subject<boolean>;

    beforeEach(async () => {
      connected$ = new Subject<boolean>();
      // Token utstedt for en time siden, så appen fornyer det når den kommer på nett
      const oldToken = { ...TOKEN_RESPONSE, issued_at: Math.floor(Date.now() / 1000) - 3600 };
      TestBed.configureTestingModule({ providers: authTestProviders(oldToken, connected$) });
      service = TestBed.inject(RegobsAuthService);
      authService = TestBed.inject(AuthService);
      httpTesting = TestBed.inject(HttpTestingController);
      storage = TestBed.inject(StorageBackend);

      // Dette skjer i AppComponent i appen
      await authService.init();
    });

    afterEach(() => {
      httpTesting.verify();
    });

    it('logs out and logs a warning when refresh fails with HTTP 400 (expired grant)', async () => {
      vi.spyOn(authService, 'configuration', 'get').mockResolvedValue(TEST_AUTH_CONFIGURATION);
      const logger = TestBed.inject(LoggingService);
      const logSpy = vi.spyOn(logger, 'log');
      const errorSpy = vi.spyOn(logger, 'error');

      connected$.next(true);
      const tokenRequest = await vi.waitFor(() => httpTesting.expectOne('/token'));
      tokenRequest.flush(
        { error: 'invalid_grant', error_description: 'AADB2C90080: The provided grant has expired.' },
        { status: 400, statusText: 'Bad Request' }
      );

      await vi.waitFor(() =>
        expect(logSpy).toHaveBeenCalledWith(
          'Could not refresh token on startup',
          expect.any(HttpErrorResponse),
          LogLevel.Warning,
          expect.any(String)
        )
      );
      expect(errorSpy).not.toHaveBeenCalled();
      await expect(storage.getItem(TOKEN_RESPONSE_KEY)).resolves.toBeNull();
      await expect(firstValueFrom(service.loggedInUser$)).resolves.toEqual(
        expect.objectContaining({ isLoggedIn: false })
      );
    });
  });
});
