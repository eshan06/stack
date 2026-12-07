import { Unbounded_600SemiBold } from '@expo-google-fonts/unbounded/600SemiBold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, type ReactNode } from 'react';

import { AppStateProvider, useAppState } from '../data/AppState';
import { colors } from '../ui/theme';

void SplashScreen.preventAutoHideAsync();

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
      <StatusBar style="light" />
      <WhenReady fontsReady={fontsReady}>
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: colors.background },
            animation: 'fade',
          }}
        >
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
