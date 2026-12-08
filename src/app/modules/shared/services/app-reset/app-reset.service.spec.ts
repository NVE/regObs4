import { TestBed } from '@angular/core/testing';
import { provideMock, injectMock } from 'src/testing/provide-mock';
import { provideTestLogger } from 'src/testing/test-logging';
import type { Mocked } from 'vitest';
import { DbHelperService } from '../../../../core/services/db-helper/db-helper.service';
import { OnReset } from '../../interfaces/on-reset.interface';
import { AppResetService } from './app-reset.service';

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
