import { ConsoleLoggingService } from './console-logging.service';

describe('ConsoleLoggingService', () => {
  let service: ConsoleLoggingService;

  beforeEach(() => {
    service = new ConsoleLoggingService();
  });

  it('writes an unhandled error to the console once', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const error = new Error('uhåndtert');

    service.unhandledError(error, 'TEST_TAG', 'Unhandled');

    expect(consoleError.mock.calls.filter(([arg]) => arg === error)).toHaveLength(1);
  });

  // AppErrorHandler kaster ikke feilen videre, så verdien vises ingen andre steder.
  it.each([0, false, '', null, undefined])('writes an unhandled value to the console even when it is %j', (thrown) => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    service.unhandledError(thrown, 'TEST_TAG', 'Unhandled');

    expect(consoleError).toHaveBeenCalledWith(thrown);
  });
});
