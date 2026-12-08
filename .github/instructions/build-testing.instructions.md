---
applyTo: 'src/**/*.spec.ts,angular.json,package.json,tsconfig*.json,vitest-base.config.mts,pipelines/**'
---

# Build and testing

- The repository pins Node.js and npm versions in `package.json`.
- Run `npm run build` for a development build, `npm run build:prod` for a production build, and `npm run lint` after code changes.
- `npm run prettier:fix` formats files under `src` using the repository's Prettier configuration.
- There is no dedicated type-check script; use the Angular build and lint commands to validate changes.

## Unit tests

Unit tests run on Vitest through `@angular/build:unit-test`, in Chromium via Playwright (browser mode). The shared runner config is `vitest-base.config.mts`. How to write specs: [testing](testing.instructions.md).

- New machine or fresh worktree: `npm ci`, then `npm run create-version-file` (generates `src/environments/version.json`, which the build and some specs import), then `npx playwright install chromium`. `create-version-file` also changes `android/app/src/main/AndroidManifest.xml` and `ios/App/App/Info.plist`; don't commit those changes.
- `npm test` runs all specs once, headless.
- `npm run test-watch` runs in watch mode with a visible browser, for debugging.
- `npm run test-ci` runs headless and writes a JUnit report to `test-reports/TESTS-vitest.xml`. The Azure pipelines run this.
- Run specific spec files with `--include` (can be repeated); only the included specs are compiled: `npx ng test --watch=false --include='src/app/core/services/draft/**/*.spec.ts'`.
- To see each test name, add `--reporters=verbose`.
- Screenshots of failing browser tests end up in `.vitest/` (gitignored).

## CI

`pipelines/regobs-ci.yml` (pull requests to `develop`) and `pipelines/regobs-web-build-release.yml` set `CI=true`, run `npx playwright install --with-deps chromium`, then `npm run test-ci`, and publish `**/TESTS-*.xml` with `PublishTestResults@2`. If a test step needs a new browser or Playwright version, update it there too.
