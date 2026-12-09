import { Unbounded_600SemiBold } from '@expo-google-fonts/unbounded/600SemiBold';
import { useFonts } from 'expo-font';
import * as Notifications from 'expo-notifications';
import { router, Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { LogBox, Platform, Settings } from 'react-native';

import { transitionEnded, transitionStarted, waitForActiveWith, whenIdle } from '../core/transitions';
import { AccessProvider, useAccess } from '../data/Access';
import { untilAppActive } from '../data/appActive';
import type { Gate } from '../data/accessStore';
import { AppStateProvider, useAppState } from '../data/AppState';
import { quietLogBoxForEndToEnd } from '../data/endToEnd';
import { LogStateProvider } from '../data/LogState';
import { startTelemetry } from '../data/telemetry';
import { REMINDER_URL, showWhileOpen } from '../data/trialReminder';
import { LaunchIntro } from '../features/launch/LaunchIntro';
import { ReadyProbe } from '../ui/ReadyProbe';
import { colors } from '../ui/theme';

// Development builds only: an end-to-end flow's launch argument keeps LogBox off the screen.
if (__DEV__ && Platform.OS === 'ios') quietLogBoxForEndToEnd(__DEV__, (key) => Settings.get(key), LogBox);
void SplashScreen.preventAutoHideAsync();
waitForActiveWith(untilAppActive);
startTelemetry();
showWhileOpen();

/** Home is under every other screen, so a test link's result still goes back to it. */
export const unstable_settings = { anchor: '(tabs)' };

/**
 * Manrope without its symbol ligatures, so "(c)", "->" and "--" stay as written
 * (scripts/strip-symbol-ligatures.py makes these from @expo-google-fonts/manrope).
 */
const Manrope_600SemiBold = require('../../assets/fonts/Manrope_600SemiBold.ttf');
const Manrope_700Bold = require('../../assets/fonts/Manrope_700Bold.ttf');
const Manrope_800ExtraBold = require('../../assets/fonts/Manrope_800ExtraBold.ttf');

/** Sheets draw over the screen under them and animate themselves. */
const SHEETS = ['how/[code]', 'rule/[id]', 'check/[id]', 'report', 'delete-data'];
/** The app itself: open once a plan is active. */
const APP = [
  'avoid-list',
  'history',
  'methodology',
  'pick',
  'profile',
  'progress',
  'share',
  'label/capture',
  'label/check',
  'lookup/[code]',
  'not-found/[code]',
  'supplement/[key]',
  'swaps/[key]/index',
  'swaps/[key]/all',
  'swaps/[key]/[code]',
  'subscription',
];
/** Before onboarding is done. */
const ONBOARDING = [
  'welcome',
  'onboarding/scan',
  'onboarding/workouts',
  'onboarding/goal',
  'onboarding/long-term',
  'onboarding/stopping',
  'onboarding/versus',
  'onboarding/take',
  'onboarding/potential',
  'onboarding/plan',
  'onboarding/result',
];
/** Open whatever the gate says: the reminder ask comes as a trial starts, and the paywall links here. */
const ANYTIME = ['reminder', 'legal/index', 'legal/privacy', 'legal/terms', 'legal/what-leaves', 'legal/scores', 'legal/[topic]'];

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
      <AccessProvider>
        <LogStateProvider>
          <StatusBar style="light" />
          <WhenReady fontsReady={fontsReady}>
            <Screens />
            <ReminderTaps />
          </WhenReady>
        </LogStateProvider>
      </AccessProvider>
    </AppStateProvider>
  );
}

/**
 * Every route, behind the gate the Access state keeps (D7 A): Welcome and onboarding until it is
 * done, the paywall until a plan is active, then the app. When the gate moves, the router leaves
 * any screen no longer open for the first screen of what is (`home`).
 */
function Screens() {
  const gate = useSettledGate(useAccess().gate);
  // Where a screen that is not open sends you: the first screen of what is.
  const home = gate === 'open' ? '/' : gate === 'welcome' ? '/welcome' : '/paywall';
  return (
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
      <Stack.Protected guard={gate === 'open'} redirectTo={home}>
        <Stack.Screen name="(tabs)" />
        {/* Scan and result are full screens; say so, or a modal below them makes them modals. */}
        <Stack.Screen name="scan" options={{ presentation: 'card' }} />
        <Stack.Screen name="result/[code]" options={{ presentation: 'card' }} />
        {SHEETS.map((name) => (
          <Stack.Screen
            key={name}
            name={name}
            options={{ presentation: 'transparentModal', animation: 'none', contentStyle: { backgroundColor: 'transparent' } }}
          />
        ))}
        {APP.map((name) => (
          <Stack.Screen key={name} name={name} />
        ))}
      </Stack.Protected>
      <Stack.Protected guard={gate === 'welcome'} redirectTo={home}>
        {ONBOARDING.map((name) => (
          <Stack.Screen key={name} name={name} />
        ))}
      </Stack.Protected>
      <Stack.Protected guard={gate !== 'open'} redirectTo={home}>
        <Stack.Screen name="paywall" options={{ gestureEnabled: false }} />
      </Stack.Protected>
      {ANYTIME.map((name) => (
        <Stack.Screen key={name} name={name} />
      ))}
    </Stack>
  );
}

/**
 * The gate as the router sees it: a change waits for the running screen transition to end, so a
 * status that arrives mid-animation (a renewal, an expiry, a restore) never swaps screens out
 * from under it (src/core/transitions.ts).
 */
function useSettledGate(gate: Gate): Gate {
  const [settled, setSettled] = useState(gate);
  useEffect(() => {
    if (gate === settled) return;
    let live = true;
    void whenIdle(() => {
      if (live) setSettled(gate);
    });
    return () => {
      live = false;
    };
  }, [gate, settled]);
  return settled;
}

/** A tap on the trial reminder opens Subscription, whether stack was running or not. */
function ReminderTaps() {
  const { gate } = useAccess();
  const response = Notifications.useLastNotificationResponse();
  const handled = useRef<string | null>(null);
  useEffect(() => {
    if (!response || gate !== 'open') return;
    const id = response.notification.request.identifier + response.notification.date;
    if (handled.current === id) return;
    handled.current = id;
    if (response.notification.request.content.data?.url === REMINDER_URL) {
      void whenIdle(() => router.push('/subscription'));
    }
  }, [response, gate]);
  return null;
}

/**
 * Keeps the splash screen up until the fonts, the saved rules and settings, and the plan status are
 * loaded. Then the launch intro draws over the first screen, starting on the splash's own frame,
 * and the splash hides once that frame is up.
 */
function WhenReady({ fontsReady, children }: { fontsReady: boolean; children: ReactNode }) {
  const { ready } = useAppState();
  const access = useAccess();
  const show = fontsReady && ready && access.ready;
  const hideSplash = useCallback(() => void SplashScreen.hideAsync(), []);
  const [introDone, setIntroDone] = useState(false);
  const onIntroDone = useCallback(() => setIntroDone(true), []);
  if (!show) return null;
  return (
    <>
      {children}
      <LaunchIntro onFirstFrame={hideSplash} onDone={onIntroDone} />
      <ReadyProbe introDone={introDone} />
    </>
  );
}
