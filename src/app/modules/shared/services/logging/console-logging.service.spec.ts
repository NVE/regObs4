import type { Mock } from 'vitest';
import { ConsoleLoggingService } from './console-logging.service';

describe('ConsoleLoggingService', () => {
  let service: ConsoleLoggingService;
  let consoleErrorSpy: Mock;

  beforeEach(() => {
    service = new ConsoleLoggingService();
    consoleErrorSpy = vi.spyOn(console, 'error').mockReturnValue(undefined);
  });

  it('writes an unhandled error to the console once', () => {
    const error = new Error('uhåndtert');

    service.unhandledError(error, 'TEST_TAG', 'Unhandled');

    expect(vi.mocked(consoleErrorSpy).mock.calls.filter(([arg]) => arg === error).length).toBe(1);
  });

  // AppErrorHandler kaster ikke feilen videre, så verdien vises ingen andre steder.
  [0, false, '', null, undefined].forEach((thrown) => {
    it(`writes an unhandled value to the console even when it is ${JSON.stringify(thrown)}`, () => {
      service.unhandledError(thrown, 'TEST_TAG', 'Unhandled');

      expect(consoleErrorSpy).toHaveBeenCalledWith(thrown);
    });
  });
});
