import type { MockedObject } from 'vitest';
import { showKeyboardAccessoryBar } from './keyboard-utils';

describe('showKeyboardAccessoryBar', () => {
  let keyboard: MockedObject<{
    setAccessoryBarVisible: (options: { isVisible: boolean }) => Promise<void>;
  }>;

  beforeEach(() => {
    keyboard = {
      setAccessoryBarVisible: vi.fn().mockName('Keyboard.setAccessoryBarVisible').mockReturnValue(Promise.resolve()),
    };
  });

  it('viser tilbehørslinja på native iOS', async () => {
    await showKeyboardAccessoryBar('ios', keyboard);
    expect(keyboard.setAccessoryBarVisible).toHaveBeenCalledTimes(1);
    expect(keyboard.setAccessoryBarVisible).toHaveBeenCalledWith({ isVisible: true });
  });

  it('kaller ikke Keyboard-pluginen på web', async () => {
    await showKeyboardAccessoryBar('web', keyboard);
    expect(keyboard.setAccessoryBarVisible).not.toHaveBeenCalled();
  });

  it('kaller ikke Keyboard-pluginen på Android', async () => {
    await showKeyboardAccessoryBar('android', keyboard);
    expect(keyboard.setAccessoryBarVisible).not.toHaveBeenCalled();
  });
});
