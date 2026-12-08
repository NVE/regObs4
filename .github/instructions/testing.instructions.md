---
applyTo: 'src/**/*.spec.ts,src/testing/**'
---

# Testing

Unit tests run on Vitest through `@angular/build:unit-test`, in headless Chromium (browser mode), zoneless and without zone.js. Vitest globals (`describe`, `it`, `expect`, `vi`) need no import. Aim for specs that are simple and look alike, not for a rule for every case.

## What to replace

- **Use real dependencies by default.** If a dependency has no complex logic and doesn't touch a boundary, let TestBed provide the real one (`providedIn: 'root'` and `@Service` services come for free). This is Angular's own guidance: <https://angular.dev/guide/testing/services#testing-services-with-dependencies>.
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

- `provideMock` is Angular's documented `useValue` + `Mocked<T>` stub pattern (<https://angular.dev/guide/testing/services#replacing-a-dependency-with-a-stub>) in one line. Methods you leave out are `undefined`, so a test that calls an unexpected method fails loudly.
- Change behaviour per test with `injectMock(Service).method.mockReturnValue(…)`.
- Don't use `useClass` fakes (except the subclass case below), `useValue` literals for services, `{}`/`null` placeholders or `vi.mock()` of app code. The builder blocks `vi.mock()` for relative paths anyway.
- `injectMock(Service)` is `TestBed.inject(Service)` typed as `Mocked<Service>`, so specs need no casts. When a spec needs the type itself, use `import type { Mocked } from 'vitest'` (types are not globals).
- Non-class tokens (`'OnReset'`, `InjectionToken`s) use a plain `{ provide, useValue }` with a `Mocked<T>` object.
- Component-level providers are replaced with `TestBed.overrideComponent(C, { set: { providers: [...] } })`.
- `vi.spyOn` is for spying on a real object (for example `Capacitor.getPlatform`). Spies are restored after every test by the shared config (`restoreMocks: true`).
- Create mocks inside `beforeEach` or the test, never at `describe` level, so no call history leaks between tests.
- Some existing specs subclass the service under test with `useClass` and override its own protected storage methods (`user-setting-service.spec.ts`). That is allowed where the boundary is not injectable. Don't add new ones when a dependency can be mocked instead.

## Shared fakes

Hand-written fakes exist only for cross-cutting services, each with one home in `src/testing/` (see the table at the end): logging (`provideTestLogger()`), the key-value `DatabaseService` (`provideFakeDatabase()`; read it back with `TestBed.inject(DatabaseService)` to seed or inspect data) and Sentry (`initSentryWithFakeTransport()`).

- Translations: `provideTranslateService()` from `@ngx-translate/core`, without arguments. No loader, no `TranslateModule.forRoot`.
- A new shared fake needs three or more specs that would use it. Until then, use `provideMock` in each spec.

## Boundaries

- **HTTP:** mock the service that makes the request, normally the generated client in `src/app/modules/common-regobs-api/services/` (`provideMock(KdvElementsService, …)`). If the request comes from a dependency of the code under test, mock that dependency. Use `provideHttpClient()` + `provideHttpClientTesting()` + `HttpTestingController` (<https://angular.dev/guide/http/testing>) only when the HTTP behaviour itself is under test: request shape, headers, status and error handling, interceptors (`RegobsAuthService`, `ApiInterceptor`, the asset fallback in `KdvService`). Then call `httpTesting.verify()` in `afterEach`. Never provide `HttpClient` as `null`.
- **NanoSql:** specs don't use the real database. Mock the service that wraps it (`UserSettingService`, `DbHelperService`, `WarningService`, …) with `provideMock`. Code whose job is to query NanoSql may use `vi.spyOn(NanoSql, 'getInstance')` with a fake query chain, as `trip-logger.service.spec.ts` does.
- **Ionic:** `Platform`, `ModalController`, `ToastController`, `AlertController` and other controllers are mocked per spec with `provideMock(Platform, { is: vi.fn(() => false) })`. There is no shared fake. When a component awaits an overlay result and then renders, the result must reach a signal (<https://ionicframework.com/docs/angular/zoneless#signals-recommended>).
- **Capacitor plugins** are JS proxies that mocking libraries can't wrap (<https://capacitorjs.com/docs/guides/mocking-plugins>). Inject the plugin through an `InjectionToken` with a factory, as `FILESYSTEM` in `file-attachment.service.ts` does, and replace the token with `{ provide: TOKEN, useValue: fake }`. If a spec needs a plugin that has no token yet, add one next to the service and mention it in the PR.
- **Router:** use `provideRouter([])` or `RouterTestingHarness`; don't mock `Router`.

## Components

- Standalone components go in `imports: [Component]`.
- Only add `provideIonicAngular({ useSetInputAPI: true })` (the same config as `main.ts`) where Ionic behaviour is under test. Use `schemas: [CUSTOM_ELEMENTS_SCHEMA]` only to keep Ionic tags that the component itself doesn't import inert. Never use `NO_ERRORS_SCHEMA`: the builder already fails on unknown elements and properties, and that's what you want.
- Follow **Act, Wait, Assert:** change state through `fixture.componentRef.setInput()`, signals, mocks or DOM events, then `await fixture.whenStable()`, then assert on the DOM or public signals. Don't call `fixture.detectChanges()`, `autoDetectChanges()` or `fixture.changeDetectorRef.markForCheck()` (it marks only the host view and doesn't refresh the template of `OnPush` components).
- Query the DOM through `fixture.nativeElement`. Component harnesses are not used: the repo has no `@angular/cdk` and Ionic ships no harnesses.

## Async and time

- Tests are `async` functions. Await promises; turn observables into promises with `firstValueFrom`/`lastValueFrom`. No `done` callbacks, no `fakeAsync`, `tick`, `flush` or `waitForAsync`. Vitest passes its test context as the first argument, not a `done` callback, so a test that waits for `done()` finishes at once and passes without running its assertions. Angular no longer recommends `fakeAsync` (<https://angular.dev/guide/testing/components-scenarios#async-tests-with-zonejs-and-fakeasync>).
- Promise assertions: `await expect(promise).resolves.toEqual(…)` and `await expect(promise).rejects.toThrow(…)`. Always `await` them, or the assertion never runs.
- Time: `vi.useFakeTimers()` **before** the code under test starts its timers or subscribes to rxjs `delay`/`timer`/`debounceTime`. Then use `await vi.advanceTimersByTimeAsync(ms)`. Use `vi.runAllTimersAsync()` only when there are no intervals, because it throws on endless intervals. The shared setup calls `vi.useRealTimers()` after each test.
- Fixed date: `vi.setSystemTime(new Date(…))` (replaces `jasmine.clock().mockDate`).
- Fake timers also fake `Date`, `requestAnimationFrame` and `performance` (<https://vitest.dev/config/faketimers>). Angular's rendering relies on these, so with fake timers on, `fixture.whenStable()` does not resolve by itself. Advance timers first (`await vi.advanceTimersByTimeAsync(0)`), then `await fixture.whenStable()`.

## Style

- Use `TestBed.inject()`, not the legacy `inject([...], fn)` wrapper.
- Read JSON fixtures with `import data from '…json'`, not `require()`.
- Already-skipped tests use `it.skip`/`describe.skip`. Mark a new skip `// TODO(vitest): <reason>`.
- Comment only for logic or setup that is hard to understand, such as why a dependency is replaced or what a non-obvious arrange step does. Never restate the `it` text. Comment language follows [language conventions](language-conventions.instructions.md).

## Examples

### Service: `app-reset.service.spec.ts`

Before:

```ts
beforeEach(() => {
  dbHelperService = jasmine.createSpyObj('DbHelperService', { resetDb: () => Promise.resolve() });
  loggingService = jasmine.createSpyObj('LoggingService', {
    log: () => {
      return;
    },
  });
  firstResetService = jasmine.createSpyObj('OnReset', ['appOnReset', 'appOnResetComplete']);
  secondResetService = jasmine.createSpyObj('OnReset', ['appOnReset', 'appOnResetComplete']);
  TestBed.configureTestingModule({
    providers: [
      { provide: DbHelperService, useValue: dbHelperService },
      { provide: LoggingService, useValue: loggingService },
      { provide: 'OnReset', useValue: firstResetService, multi: true },
      { provide: 'OnReset', useValue: secondResetService, multi: true },
    ],
  });
});

beforeEach(inject([AppResetService], (appResetService: AppResetService) => {
  service = appResetService;
}));
```

After:

```ts
describe('AppResetService', () => {
  let resetServices: Mocked<OnReset>[];
  let service: AppResetService;

  beforeEach(() => {
    resetServices = [
      { appOnReset: vi.fn(), appOnResetComplete: vi.fn() },
      { appOnReset: vi.fn(), appOnResetComplete: vi.fn() },
    ];
    TestBed.configureTestingModule({
      providers: [
        provideMock(DbHelperService, { resetDb: vi.fn(async () => undefined) }),
        provideTestLogger(),
        ...resetServices.map((useValue) => ({ provide: 'OnReset', useValue, multi: true })),
      ],
    });
    service = TestBed.inject(AppResetService);
  });

  it('calls appOnReset and appOnResetComplete on all OnReset providers', async () => {
    await service.resetApp();

    expect(injectMock(DbHelperService).resetDb).toHaveBeenCalledOnce();
    for (const reset of resetServices) {
      expect(reset.appOnReset).toHaveBeenCalledOnce();
      expect(reset.appOnResetComplete).toHaveBeenCalledOnce();
    }
  });
});
```

### Component: `geo-name.component.spec.ts`

Before:

```ts
beforeEach(() => {
  TestBed.configureTestingModule({ imports: [GeoNameComponent], providers: [provideMock(GeoHelperService)] });
  geoHelperService = TestBed.inject(GeoHelperService) as unknown as Spied<GeoHelperService>;
  geoHelperService.getName$.and.returnValue(of(dummyname));
  fixture = TestBed.createComponent(GeoNameComponent);
  fixture.componentRef.setInput('geoHazards', [GeoHazard.Snow]);
  component = fixture.componentInstance;
  fixture.autoDetectChanges();
});

it('should display observable name from geoHelperService', async () => {
  await fixture.whenStable();
  const htmlElement: HTMLElement = fixture.debugElement.nativeElement;
  expect(geoHelperService.getName$).toHaveBeenCalled();
  expect(geoHelperService.getName$).toHaveBeenCalledTimes(1);
  expect(component.name()).toBe(dummyname);
  expect(htmlElement.textContent).toBe(dummyname);
});
```

After:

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

### Time: `user-setting-service.spec.ts`

Before:

```ts
it('should not be possible to overwrite usersettings using the update method early', fakeAsync(() => {
  // ...configureTestingModule
  const service = TestBed.inject(UserSettingService);
  service.init();

  // Update usersettings early (before waiting for userSettings$)
  service.updateUserSettings({ copyright: 'Kantkorn48' });

  tick(300);
  // Vent litt, men siden det tar 1 sek å lese fra db bør den ikke ha lagret noe enda
  // (Da hadde vi risikert å overskrevet data, siden lesing tar 1 sek)

  expect(saveSpy).toHaveBeenCalledTimes(0);
  expect(db).toEqual({ photographer: 'Hestejente3000' });

  tick(1500);
  // Nå bør den ha lagra.

  expect(saveSpy).toHaveBeenCalledTimes(1);
  expect(db).toEqual({ photographer: 'Hestejente3000', copyright: 'Kantkorn48' });

  // Sjekk at public usersettings også stemmer
  const userSettings = firstValueFrom(service.userSetting$);
  expectAsync(userSettings).toBeResolvedTo({
    photographer: 'Hestejente3000',
    copyright: 'Kantkorn48',
  } as unknown as UserSetting);
}));
```

After (`saveSpy` is now `vi.fn(...)`, created in `beforeEach`; the `expectAsync` before was never awaited and so never ran):

```ts
it('does not save an early update before the stored settings are read', async () => {
  vi.useFakeTimers();
  // ...configureTestingModule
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
```

## `src/testing/`

All shared test code lives here and nowhere under `src/app` (`src/tsconfig.app.json` excludes `testing/**`). Import it as `src/testing/<file>`.

| File                       | Exports                                                                                                                                |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `setup.ts`                 | Runs before each spec file: `afterEach(() => vi.useRealTimers())`. TestBed itself is set up by the builder.                            |
| `provide-mock.ts`          | `provideMock<T>(token: ProviderToken<T>, impl?: Partial<Mocked<T>>): Provider` and `injectMock<T>(token: ProviderToken<T>): Mocked<T>` |
| `test-logging.ts`          | `TestLoggingService`, `provideTestLogger(): EnvironmentProviders`                                                                      |
| `fake-database.ts`         | `FakeDatabaseService` (in-memory `Map`, same API as `DatabaseService`), `provideFakeDatabase(): Provider`                              |
| `sentry-test-transport.ts` | `initSentryWithFakeTransport(options?: BrowserOptions, init = Sentry.init): SentryEvent[]`                                             |

The shared Vitest config (`runnerConfig`) sets `restoreMocks: true`.
