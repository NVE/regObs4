import { HttpErrorResponse, HttpStatusCode } from '@angular/common/http';
import { nowInSeconds, StorageBackend } from '@openid/appauth';
import { RegobsAuthServiceOverride } from './regobs-auth-service-override';
import { TOKEN_RESPONSE_FULL_KEY } from './regobs-auth.service';
import { TokenResponseFullJson } from './token-response-full';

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

const tokenIssuedAt = (issuedAt: number): TokenResponseFullJson => ({
  access_token: 'access',
  refresh_token: 'refresh',
  issued_at: issuedAt,
  refresh_token_expires_in: '86400',
});

// TODO(vitest): Builderen ser bort fra "browser"-feltet, så ionic-appauth får Node-versjonen av uuid
// (crypto.randomFillSync finnes ikke i nettleseren). Fjern skip når vitest-base.config.mts har et uuid-alias.
describe.skip('RegobsAuthServiceOverride.shouldTokensBeCleared', () => {
  let storage: InMemoryStorageBackend;
  let service: RegobsAuthServiceOverride;

  beforeEach(() => {
    storage = new InMemoryStorageBackend();
    service = new RegobsAuthServiceOverride(undefined, storage);
  });

  describe('with a valid refresh token', () => {
    beforeEach(async () => {
      await storage.setItem(TOKEN_RESPONSE_FULL_KEY, JSON.stringify(tokenIssuedAt(nowInSeconds())));
    });

    it.each([HttpStatusCode.BadRequest, HttpStatusCode.Unauthorized])('clears tokens on HTTP %i', async (status) => {
      await expect(service.shouldTokensBeCleared(new HttpErrorResponse({ status }))).resolves.toBe(true);
    });

    it('keeps tokens on other HTTP errors', async () => {
      const error = new HttpErrorResponse({ status: HttpStatusCode.ImATeapot });

      await expect(service.shouldTokensBeCleared(error)).resolves.toBe(false);
    });

    it('keeps tokens when the server configuration cannot be fetched (no network)', async () => {
      const error = new Error('Unable To Obtain Server Configuration');

      await expect(service.shouldTokensBeCleared(error)).resolves.toBe(false);
    });
  });

  it('clears tokens on any HTTP error when the refresh token has expired', async () => {
    await storage.setItem(TOKEN_RESPONSE_FULL_KEY, JSON.stringify(tokenIssuedAt(1584779614)));
    const error = new HttpErrorResponse({ status: HttpStatusCode.ImATeapot });

    await expect(service.shouldTokensBeCleared(error)).resolves.toBe(true);
  });

  it('clears tokens when no token is stored', async () => {
    const error = new HttpErrorResponse({ status: HttpStatusCode.ImATeapot });

    await expect(service.shouldTokensBeCleared(error)).resolves.toBe(true);
  });
});
