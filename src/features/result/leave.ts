/**
 * Leaving a result screen. Opened from the scanner (straight, or through "not found" and the
 * label photos), Back returns to the scanner; opened from Home, the stack or Scan history, it
 * returns there. "Scan another" always ends on the scanner.
 */
import { router, useNavigation } from 'expo-router';
import { useCallback } from 'react';

export function useLeaveResult(): { back: () => void; scanAnother: () => void } {
  const navigation = useNavigation();
  const fromScanner = useCallback(() => {
    // The root stack holds the scanner when the result was reached from it.
    const routes = navigation.getParent()?.getState()?.routes ?? navigation.getState()?.routes ?? [];
    return routes.some((r) => r.name === 'scan');
  }, [navigation]);
  const back = useCallback(() => {
    if (fromScanner()) router.dismissTo('/scan');
    else if (router.canGoBack()) router.back();
    else router.replace('/');
  }, [fromScanner]);
  const scanAnother = useCallback(() => router.dismissTo('/scan'), []);
  return { back, scanAnother };
}
