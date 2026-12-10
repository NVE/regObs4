---
applyTo: 'src/**/*.spec.ts,src/testing/**'
---

# Testing

Specs run zoneless, without zone.js. All spec files share one browser page (the builder sets `isolate: false`), so anything a test changes outside TestBed (`window`, `localStorage`, module-level state, spies, timers) carries over into later tests and files unless it is reset. How to run them: [build and testing](build-testing.instructions.md). Vitest globals (`describe`, `it`, `expect`, `vi`) need no import. Aim for specs that are simple and look alike, not for a rule for every case. Where this file conflicts with the angular-developer skill, this file wins.

## What to replace

- **Use real dependencies by default.** If a dependency has no complex logic and doesn't touch a boundary, let TestBed provide the real one (`providedIn: 'root'` and `@Service` services come for free). This is Angular's own guidance.
- **Replace only at boundaries:** HTTP, database/storage, Capacitor/Cordova plugins, Ionic controllers and `Platform`, time, logging/Sentry, and heavy logic that is not under test.
- **Plain functions and classes without dependencies** are tested without TestBed.

## How to replace a service

There is one way: `provideMock` from `src/testing`, with the methods the test needs as `vi.fn()`, read back with `injectMock`.

```ts
TestBed.configureTestingModule({
  providers: [provideMock(GeoHelperService, { getName$: vi.fn(() => of('Tromsø')) })],
});
// ...
expect(injectMock(GeoHelperService).getName$).toHaveBeenCalledOnce();
```

- `provideMock` is Angular's documented `useValue` + `Mocked<T>` stub pattern in one line. Methods you leave out are `undefined`, so a test that calls an unexpected method fails loudly.
- Change behaviour per test with `injectMock(Service).method.mockReturnValue(…)`.
- App code is never replaced with `vi.mock()`; the builder blocks it for relative paths anyway.
- `injectMock(Service)` is `TestBed.inject(Service)` typed as `Mocked<Service>`, so specs need no casts. When a spec needs the type itself, use `import type { Mocked } from 'vitest'` (types are not globals).
- Non-class tokens (`'OnReset'`, `InjectionToken`s) use a plain `{ provide, useValue }` with a `Mocked<T>` object.
- Component-level providers are replaced with `TestBed.overrideComponent(C, { set: { providers: [...] } })`.
- `vi.spyOn` is for spying on a real object (for example `Capacitor.getPlatform`). The shared config (`vitest-base.config.mts`) sets `restoreMocks: true`, so spies are restored after every test.
- Create mocks inside `beforeEach` or the test, never at `describe` level, so no call history leaks between tests.
- Some existing specs subclass the service under test with `useClass` and override its own protected storage methods (`src/app/core/services/user-setting/user-setting-service.spec.ts`). That is allowed where the boundary is not injectable. Don't add new ones when a dependency can be mocked instead.

## Shared fakes

All shared test code lives in `src/testing/` and nowhere under `src/app` (`src/tsconfig.app.json` excludes `testing/**`). Import it as `src/testing/<file>`. Hand-written fakes exist only for cross-cutting services: logging (`provideTestLogger()`), the key-value `DatabaseService` (`provideFakeDatabase()`; read it back with `TestBed.inject(DatabaseService)` to seed or inspect data) and Sentry (`initSentryWithFakeTransport()`).

- Translations: `provideTranslateService()` from `@ngx-translate/core`, without arguments. No loader, no `TranslateModule.forRoot`.
- A new shared fake needs three or more specs that would use it. Until then, use `provideMock` in each spec.

## Boundaries

- **HTTP:** mock the service that makes the request, normally the generated client in `src/app/modules/common-regobs-api/services/` (`provideMock(KdvElementsService, …)`). If the request comes from a dependency of the code under test, mock that dependency. Use `provideHttpClient()` + `provideHttpClientTesting()` + `HttpTestingController` only when the HTTP behaviour itself is under test: request shape, headers, status and error handling, interceptors (`RegobsAuthService`, `ApiInterceptor`, the asset fallback in `KdvService`). Then call `httpTesting.verify()` in `afterEach`.
- **NanoSql:** specs don't use the real database. Mock the service that wraps it (`UserSettingService`, `DbHelperService`, `WarningService`, …) with `provideMock`. Code whose job is to query NanoSql may use `vi.spyOn(NanoSql, 'getInstance')` with a fake query chain, as `src/app/core/services/trip-logger/trip-logger.service.spec.ts` does.
- **Ionic:** `Platform`, `ModalController`, `ToastController`, `AlertController` and other controllers are mocked per spec with `provideMock(Platform, { is: vi.fn(() => false) })`. There is no shared fake. When a component awaits an overlay result and then renders, the result must reach a signal (<https://ionicframework.com/docs/angular/zoneless#signals-recommended>).
- **Capacitor plugins** are JS proxies that mocking libraries can't wrap. Inject the plugin through an `InjectionToken` with a factory, as `FILESYSTEM` in `src/app/modules/common-registration/services/add-new-attachment/file-attachment.service.ts` does, and replace the token with `{ provide: TOKEN, useValue: fake }`. If a spec needs a plugin that has no token yet, add one next to the service and mention it in the PR.
- **Router:** use `provideRouter([])` or `RouterTestingHarness`; don't mock `Router`.

## Components

- Standalone components go in `imports: [Component]`.
- Only add `provideIonicAngular({ useSetInputAPI: true })` (the same config as `main.ts`) where Ionic behaviour is under test. Use `schemas: [CUSTOM_ELEMENTS_SCHEMA]` only to keep Ionic tags that the component itself doesn't import inert. Never use `NO_ERRORS_SCHEMA`: the builder already fails on unknown elements and properties, and that's what you want.
- Follow **Act, Wait, Assert** from the angular-developer skill, with no manual change detection (`detectChanges()`, `autoDetectChanges()`, `markForCheck()`). Act through `fixture.componentRef.setInput()`, signals, mocks or DOM events; assert on the DOM or public signals.
- Query the DOM through `fixture.nativeElement`. Component harnesses are not used: the repo has no `@angular/cdk` and Ionic ships no harnesses.

## Async and time

- Tests are `async` functions. Await promises; turn observables into promises with `firstValueFrom`/`lastValueFrom`. No `done` callbacks, no `fakeAsync`, `tick`, `flush` or `waitForAsync`. Vitest passes its test context as the first argument, not a `done` callback, so a test that waits for `done()` finishes at once and passes without running its assertions.
- Promise assertions: `await expect(promise).resolves.toEqual(…)` and `await expect(promise).rejects.toThrow(…)`. Always `await` them, or the assertion never runs.
- Time: `vi.useFakeTimers()` **before** the code under test starts its timers or subscribes to rxjs `delay`/`timer`/`debounceTime`. Then use `await vi.advanceTimersByTimeAsync(ms)`. Use `vi.runAllTimersAsync()` only when there are no intervals, because it throws on endless intervals. The shared setup (`src/testing/setup.ts`) calls `vi.useRealTimers()` after each test. Example: `src/app/core/services/user-setting/user-setting-service.spec.ts`.
- Fixed date: `vi.setSystemTime(new Date(…))`.
- Fake timers also fake `Date`, `requestAnimationFrame` and `performance`. Angular's rendering relies on these, so with fake timers on, `fixture.whenStable()` does not resolve by itself. Advance timers first (`await vi.advanceTimersByTimeAsync(0)`), then `await fixture.whenStable()`.

## Style

- Use `TestBed.inject()`, not the legacy `inject([...], fn)` wrapper.
- Read JSON fixtures with `import data from '…json'`, not `require()`.
- Skip a test with `it.skip`/`describe.skip` and a comment saying why.
- Comment only for logic or setup that is hard to understand, such as why a dependency is replaced or what a non-obvious arrange step does. Never restate the `it` text. Comment language follows [language conventions](language-conventions.instructions.md).

## Examples

Copy the style, not the names.

- Service: `src/app/modules/shared/services/app-reset/app-reset.service.spec.ts`. Boundaries are replaced with `provideMock`/`provideTestLogger()`, and the `'OnReset'` multi-provider token gets plain `Mocked<OnReset>` objects.
- Time: `src/app/core/services/user-setting/user-setting-service.spec.ts`.
- Component: `src/app/modules/shared/components/geo-name/geo-name.component.spec.ts`, shown here. Act, Wait, Assert: set the input, `await fixture.whenStable()`, assert on the DOM.

```ts
describe('GeoNameComponent', () => {
  let fixture: ComponentFixture<GeoNameComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [GeoNameComponent],
      providers: [provideMock(GeoHelperService, { getName$: vi.fn(() => of('Tromsø')) })],
    });
    fixture = TestBed.createComponent(GeoNameComponent);
    fixture.componentRef.setInput('geoHazards', [GeoHazard.Snow]);
  });

  it('shows the name from GeoHelperService', async () => {
    await fixture.whenStable();

    expect(fixture.nativeElement.textContent).toBe('Tromsø');
    expect(injectMock(GeoHelperService).getName$).toHaveBeenCalledOnce();
  });
});
```
