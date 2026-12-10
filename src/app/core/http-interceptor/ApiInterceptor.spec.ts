import { HTTP_INTERCEPTORS, HttpClient, provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { StorageBackend } from '@openid/appauth';
import { firstValueFrom, of } from 'rxjs';
import { LoggedInUser } from 'src/app/modules/login/models/logged-in-user.model';
import { RegobsAuthService } from 'src/app/modules/auth/services/regobs-auth.service';
import { injectMock, provideMock } from 'src/testing/provide-mock';
import { provideTestLogger } from 'src/testing/test-logging';
import { ApiVersionService } from '../services/api-version/api-version.service';
import { ApiInterceptor } from './ApiInterceptor';

describe('ApiInterceptor', () => {
  const url = 'https://api.regobs.no/v6/Search/MyRegistrations';
  let http: HttpClient;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptorsFromDi()),
        provideHttpClientTesting(),
        { provide: HTTP_INTERCEPTORS, useClass: ApiInterceptor, multi: true },
        provideMock(RegobsAuthService, {
          refreshToken: vi.fn(async () => undefined),
          signIn: vi.fn(),
          loggedInUser$: of<LoggedInUser>({ isLoggedIn: true, token: 'token1' }),
        }),
        provideTestLogger(),
        provideMock(StorageBackend, { setItem: vi.fn() }),
        provideMock(ApiVersionService, { setSunsetDate: vi.fn() }),
      ],
    });
    http = TestBed.inject(HttpClient);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('sender innloggings-token til Regobs-API-kall som krever innlogging', async () => {
    const response = firstValueFrom(http.get(url));

    const req = httpTesting.expectOne(url);
    expect(req.request.headers.get('Authorization')).toBe('Bearer token1');
    req.flush({ ok: true });

    await expect(response).resolves.toEqual({ ok: true });
    expect(injectMock(RegobsAuthService).refreshToken).not.toHaveBeenCalled();
  });

  it('fornyer tokenet og prøver kallet på nytt bare én gang når Regobs-API svarer 401', async () => {
    const response = firstValueFrom(http.get(url));

    httpTesting.expectOne(url).flush(null, { status: 401, statusText: 'Unauthorized' });
    // Nytt forsøk sendes først når refreshToken() har løst seg
    const retry = await vi.waitFor(() => httpTesting.expectOne(url));
    retry.flush(null, { status: 401, statusText: 'Unauthorized' });

    await expect(response).rejects.toEqual(expect.objectContaining({ status: 401 }));
    expect(injectMock(RegobsAuthService).refreshToken).toHaveBeenCalledOnce();
  });
});
