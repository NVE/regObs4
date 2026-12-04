import { showKeyboardAccessoryBar } from './keyboard-utils';

describe('showKeyboardAccessoryBar', () => {
  let keyboard: jasmine.SpyObj<{ setAccessoryBarVisible: (options: { isVisible: boolean }) => Promise<void> }>;

  beforeEach(() => {
    keyboard = jasmine.createSpyObj('Keyboard', { setAccessoryBarVisible: Promise.resolve() });
  });

  it('viser tilbehørslinja på native iOS', async () => {
    await showKeyboardAccessoryBar('ios', keyboard);
    expect(keyboard.setAccessoryBarVisible).toHaveBeenCalledOnceWith({ isVisible: true });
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
