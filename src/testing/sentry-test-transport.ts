import * as Sentry from '@sentry/angular';
import type { BrowserOptions, Event as SentryEvent } from '@sentry/angular';

// Brukes bare i tester. Initialiserer Sentry med en falsk transport, slik at testene kan se hendelsene
// som faktisk ville blitt sendt (etter alle integrasjoner og event processors) uten nettverkskall.
export function initSentryWithFakeTransport(
  options: BrowserOptions = {},
  init: (options: BrowserOptions) => void = Sentry.init
): SentryEvent[] {
  const sentEvents: SentryEvent[] = [];
  init({
    ...options,
    dsn: 'https://public@sentry.invalid/1',
    enabled: true,
    transport: () => ({
      send: () => Promise.resolve({}),
      flush: () => Promise.resolve(true),
    }),
    beforeSend: (event) => {
      sentEvents.push(event);
      return event;
    },
  });
  return sentEvents;
}
