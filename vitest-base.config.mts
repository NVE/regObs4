import { defineConfig } from 'vitest/config';

// Angular-builderen eier resten av Vitest-oppsettet (nettleser, include, TestBed).
// Her ligger bare det builderen ikke har egne valg for.
export default defineConfig({
  test: {
    // Alle spec-filer kjører i samme nettleser (isolate: false), så vi.spyOn må nullstilles etter hver test.
    restoreMocks: true,
  },
});
