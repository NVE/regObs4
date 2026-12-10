// Kjøres før hver spec-fil. TestBed settes opp av Angular-builderen.

afterEach(() => {
  // restoreMocks rydder ikke opp falske timere. Alle spec-filer kjører i samme nettleser
  // (isolate: false), så en test som glemmer vi.useRealTimers() ville latt falske setTimeout,
  // Date og requestAnimationFrame (og en vi.setSystemTime-dato) leve videre i neste test og
  // neste fil. Da henger fixture.whenStable(), og datoavhengige tester feiler tilfeldig.
  vi.useRealTimers();
});
