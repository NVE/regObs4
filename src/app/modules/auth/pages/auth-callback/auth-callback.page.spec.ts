import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { injectMock, provideMock } from 'src/testing/provide-mock';
import { RegobsAuthService } from '../../services/regobs-auth.service';
import { AuthCallbackPage } from './auth-callback.page';

describe('AuthCallbackPage', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideMock(RegobsAuthService, { authorizationCallback: vi.fn() }),
        provideRouter([{ path: 'auth/callback', component: AuthCallbackPage }]),
      ],
    });
  });

  it('passes the full callback URL to the authorization callback', async () => {
    const harness = await RouterTestingHarness.create();

    await harness.navigateByUrl('/auth/callback?state=abc&code=123', AuthCallbackPage);

    expect(injectMock(RegobsAuthService).authorizationCallback).toHaveBeenCalledExactlyOnceWith(
      `${window.location.origin}/auth/callback?state=abc&code=123`
    );
  });
});
