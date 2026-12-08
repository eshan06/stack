import { Unbounded_600SemiBold } from '@expo-google-fonts/unbounded/600SemiBold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, type ReactNode } from 'react';

import { transitionEnded, transitionStarted } from '../core/transitions';
import { AppStateProvider, useAppState } from '../data/AppState';
import { LogStateProvider } from '../data/LogState';
import { colors } from '../ui/theme';

void SplashScreen.preventAutoHideAsync();

/** Home is under every other screen, so a test link's result still goes back to it. */
export const unstable_settings = { anchor: '(tabs)' };

/**
 * Manrope without its symbol ligatures, so "(c)", "->" and "--" stay as written
 * (scripts/strip-symbol-ligatures.py makes these from @expo-google-fonts/manrope).
 */
const Manrope_600SemiBold = require('../../assets/fonts/Manrope_600SemiBold.ttf');
const Manrope_700Bold = require('../../assets/fonts/Manrope_700Bold.ttf');
const Manrope_800ExtraBold = require('../../assets/fonts/Manrope_800ExtraBold.ttf');

export default function RootLayout() {
  const [loaded, error] = useFonts({
    Unbounded_600SemiBold,
    Manrope_600SemiBold,
    Manrope_700Bold,
    Manrope_800ExtraBold,
  });

  const fontsReady = loaded || !!error;
  return (
    <AppStateProvider>
      <LogStateProvider>
        <StatusBar style="light" />
        <WhenReady fontsReady={fontsReady}>
          <Stack
            screenListeners={{
              transitionStart: (e) => transitionStarted(e.target),
              transitionEnd: (e) => transitionEnded(e.target),
            }}
            screenOptions={{
              headerShown: false,
              contentStyle: { backgroundColor: colors.background },
              animation: 'fade',
            }}
          >
            {/* Scan and result are full screens; say so, or a modal below them makes them modals. */}
            <Stack.Screen name="scan" options={{ presentation: 'card' }} />
            <Stack.Screen name="result/[code]" options={{ presentation: 'card' }} />
            {/* Sheets draw over the screen under them and animate themselves. */}
            {SHEETS.map((name) => (
              <Stack.Screen
                key={name}
                name={name}
                options={{
                  presentation: 'transparentModal',
                  animation: 'none',
                  contentStyle: { backgroundColor: 'transparent' },
                }}
              />
            ))}
          </Stack>
        </WhenReady>
      </LogStateProvider>
    </AppStateProvider>
  );
}

const SHEETS = ['how/[code]', 'rule/[id]', 'check/[id]', 'report', 'delete-data'];

/** Keeps the splash screen up until the fonts and the phone's saved rules and settings are loaded. */
function WhenReady({ fontsReady, children }: { fontsReady: boolean; children: ReactNode }) {
  const { ready } = useAppState();
  const show = fontsReady && ready;
  useEffect(() => {
    if (show) void SplashScreen.hideAsync();
  }, [show]);
  return show ? children : null;
}
