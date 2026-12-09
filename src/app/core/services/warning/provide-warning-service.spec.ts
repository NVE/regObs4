import { TestBed } from '@angular/core/testing';
import { Capacitor } from '@capacitor/core';
import { firstValueFrom, of } from 'rxjs';
import { GeoHazard } from 'src/app/modules/common-core/models';
import { injectMock, provideMock } from 'src/testing/provide-mock';
import { provideTestLogger } from 'src/testing/test-logging';
import type { Mock } from 'vitest';
import { provideWarningService } from './provide-warning-service';
import { WARNING_NATIVE_SERVICE_LOADER } from './warning-native-service-loader';
import { WarningGroup } from './warning-group.model';
import { WarningService } from './warning.service';

const favourites = [
  new WarningGroup({
    id: '3011_10',
    regionId: '3011',
    regionName: 'Tromsø',
    geoHazard: GeoHazard.Snow,
    counties: [],
    warnings: [],
  }),
];

// Står i stedet for WarningNativeService, som trenger kart, database og HTTP
abstract class NativeStandIn extends WarningService {}

describe('provideWarningService', () => {
  let loader: Mock<() => Promise<typeof NativeStandIn>>;

  function setup(isNative: boolean) {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(isNative);
    loader = vi.fn(async () => NativeStandIn);
    TestBed.configureTestingModule({
      providers: [
        provideWarningService(),
        provideMock(NativeStandIn, {
          warningGroupInMapViewObservable$: of({ center: favourites, viewBounds: [], buffer: [] }),
          updateWarnings: vi.fn(async () => undefined),
          getWarningGroupFavouritesObservable: vi.fn(() => of(favourites)),
          getIsFavouriteObservable: vi.fn(() => of(true)),
          addToFavourite: vi.fn(async () => undefined),
        }),
        { provide: WARNING_NATIVE_SERVICE_LOADER, useValue: loader },
        provideTestLogger(),
      ],
    });
    return TestBed.inject(WarningService);
  }

  it('laster aldri den native implementasjonen på web', async () => {
    const service = setup(false);

    await service.updateWarnings();
    await expect(firstValueFrom(service.warningGroupInMapViewObservable$)).resolves.toBeNull();
    await expect(firstValueFrom(service.warningsForCurrentGeoHazardObservable$)).resolves.toEqual([]);

    expect(loader).not.toHaveBeenCalled();
  });

  it('sender kallene videre til den lastede implementasjonen på native', async () => {
    const service = setup(true);
    const native = injectMock(NativeStandIn);
    const cancel = Promise.resolve();

    await service.updateWarnings(cancel);
    await service.addToFavourite('3011', GeoHazard.Snow);

    expect(native.updateWarnings).toHaveBeenCalledWith(cancel);
    expect(native.addToFavourite).toHaveBeenCalledWith('3011', GeoHazard.Snow);
    await expect(firstValueFrom(service.getWarningGroupFavouritesObservable())).resolves.toBe(favourites);
    await expect(firstValueFrom(service.getIsFavouriteObservable('3011', GeoHazard.Snow))).resolves.toBe(true);
    await expect(firstValueFrom(service.warningGroupInMapViewObservable$)).resolves.toEqual({
      center: favourites,
      viewBounds: [],
      buffer: [],
    });
    expect(loader).toHaveBeenCalledOnce();
  });
});
