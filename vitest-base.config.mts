import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Angular-builderen eier resten av Vitest-oppsettet (nettleser, include, TestBed).
// Her ligger bare det builderen ikke har egne valg for.
export default defineConfig({
  resolve: {
    alias: [
      // Builderen ser bort fra "browser"-feltet i package.json, så uten dette får vi
      // Node-versjonen av NanoSql, som krever Buffer.
      { find: /^@nano-sql\/core$/, replacement: '@nano-sql/core/lib/index.js' },
      // Samme for uuid (brukt av ionic-appauth): Node-versjonen krever crypto.randomFillSync.
      // Absolutt sti, fordi "exports" i uuid stenger for import av undermappen.
      {
        find: /^uuid$/,
        replacement: fileURLToPath(new URL('./node_modules/uuid/dist/esm-browser/index.js', import.meta.url)),
      },
      // Valgfri pakke som ikke er installert (externalDependencies i build-målet).
      {
        find: /^marked-katex-extension$/,
        replacement: fileURLToPath(new URL('./src/testing/marked-katex-extension.stub.ts', import.meta.url)),
      },
    ],
  },
  test: {
    // Alle spec-filer kjører i samme nettleser (isolate: false), så vi.spyOn må nullstilles etter hver test.
    restoreMocks: true,
  },
});
