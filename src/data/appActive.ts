/**
 * The wait src/core/transitions.ts runs before it navigates: until the app is active again after a
 * system sheet (the App Store's purchase confirmation, Face ID), and never longer than
 * ACTIVE_TIMEOUT_MS, so a state that never comes back cannot hold navigation.
 */
import { AppState } from 'react-native';

export const ACTIVE_TIMEOUT_MS = 3000;

export function untilAppActive(): Promise<void> {
  if (AppState.currentState === 'active') return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      sub.remove();
      resolve();
    };
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') done();
    });
    const timer = setTimeout(done, ACTIVE_TIMEOUT_MS);
  });
}
