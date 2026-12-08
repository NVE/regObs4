import { defineConfig } from 'vitest/config';

// Angular-builderen eier resten av Vitest-oppsettet (nettleser, include, TestBed).
// Her ligger bare det builderen ikke har egne valg for.
export default defineConfig({
  resolve: {
    alias: [
      // Builderen ser bort fra "browser"-feltet i package.json, så uten dette får vi
      // Node-versjonen av NanoSql, som krever Buffer.
      { find: /^@nano-sql\/core$/, replacement: '@nano-sql/core/lib/index.js' },
    ],
  },
  test: {
    // Alle spec-filer kjører i samme nettleser (isolate: false), så vi.spyOn må nullstilles etter hver test.
    restoreMocks: true,
  },
});
