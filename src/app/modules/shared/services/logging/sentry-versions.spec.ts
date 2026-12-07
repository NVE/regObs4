import * as Sentry from '@sentry/angular';
import { SDK_VERSION as sentryCoreVersion } from '@sentry/core';
import sentryCapacitorPackage from '@sentry/capacitor/package.json';

// @sentry/angular, @sentry/core og @sentry/capacitor må oppdateres sammen, til versjoner som passer.
// Ellers kan appen få flere kopier av @sentry/core. Da virker ikke consoleSandbox, som SentryService
// importerer fra @sentry/core, og hver uhåndterte feil gir en ekstra console-breadcrumb uten noen feilmelding.
describe('Sentry-pakkene', () => {
  it('@sentry/core har samme versjon som @sentry/core-en @sentry/angular bruker', () => {
    expect(sentryCoreVersion).toBe(Sentry.SDK_VERSION);
  });

  it('@sentry/angular har versjonen @sentry/capacitor krever', () => {
    expect(Sentry.SDK_VERSION).toBe(sentryCapacitorPackage.peerDependencies['@sentry/angular']);
  });

  it('@sentry/capacitor bruker samme versjon av @sentry/core som resten av appen', () => {
    expect(sentryCapacitorPackage.dependencies['@sentry/core']).toBe(sentryCoreVersion);
  });
});
