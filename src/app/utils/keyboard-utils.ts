import { Capacitor } from '@capacitor/core';
import { Keyboard, KeyboardPlugin } from '@capacitor/keyboard';

/**
 * Viser tilbehørslinja over tastaturet på iOS.
 *
 * Bruker Capacitor sin plattform og ikke Ionic sin `platform.is('ios')`, fordi Ionic også
 * svarer `ios` for nettleseren på iPhone/iPad. Keyboard-pluginen finnes bare i native app,
 * og på web feiler den med "Keyboard" plugin is not implemented on web (REGOBS-APP-4FE).
 */
export async function showKeyboardAccessoryBar(
  platform: string = Capacitor.getPlatform(),
  keyboard: Pick<KeyboardPlugin, 'setAccessoryBarVisible'> = Keyboard
): Promise<void> {
  if (platform !== 'ios') {
    return;
  }
  await keyboard.setAccessoryBarVisible({ isVisible: true });
}
