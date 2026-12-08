import type { KeyboardPlugin } from '@capacitor/keyboard';
import type { Mocked } from 'vitest';
import { showKeyboardAccessoryBar } from './keyboard-utils';

describe('showKeyboardAccessoryBar', () => {
  let keyboard: Mocked<Pick<KeyboardPlugin, 'setAccessoryBarVisible'>>;

  beforeEach(() => {
    keyboard = { setAccessoryBarVisible: vi.fn(async () => undefined) };
  });

  it('viser tilbehørslinja på native iOS', async () => {
    await showKeyboardAccessoryBar('ios', keyboard);

    expect(keyboard.setAccessoryBarVisible).toHaveBeenCalledExactlyOnceWith({ isVisible: true });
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
