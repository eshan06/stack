import { Unbounded_600SemiBold } from '@expo-google-fonts/unbounded/600SemiBold';
import { useFonts } from 'expo-font';
import * as Notifications from 'expo-notifications';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';

import { waitForActiveWith } from '../core/transitions';
import { offsetAt } from '../core/weeks';
import { AccessProvider, useAccess } from '../data/Access';
import { AccountProvider } from '../data/account/Account';
import { untilAppActive } from '../data/appActive';
import { AppStateProvider, useAppState } from '../data/AppState';
import { checkinOfUrl, checkinPlans, syncCheckins } from '../data/checkin';
import { LogStateProvider, useLog } from '../data/LogState';
import { startTelemetry } from '../data/telemetry';
import { REMINDER_URL, showWhileOpen } from '../data/trialReminder';
import { LaunchIntro } from '../features/launch/LaunchIntro';
import { BuyQuestion } from '../features/swaps/BuyQuestion';
import { nav } from '../ui/nav';
import { ReadyProbe } from '../ui/ReadyProbe';
import { RootStack } from '../ui/RootStack';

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
          <AccountProvider>
            <StatusBar style="light" />
            <WhenReady fontsReady={fontsReady}>
              <RootStack />
              <ReminderTaps />
              <CheckinSync />
              <BuyQuestion />
            </WhenReady>
          </AccountProvider>
        </LogStateProvider>
      </AccessProvider>
    </AppStateProvider>
  );
}

/**
 * A tap on the trial reminder opens Subscription, and one on a monthly check-in opens Progress on
 * its month, whether stack was running or not.
 */
function ReminderTaps() {
  const { gate } = useAccess();
  const response = Notifications.useLastNotificationResponse();
  const handled = useRef<string | null>(null);
  useEffect(() => {
    if (!response || gate !== 'open') return;
    const id = response.notification.request.identifier + response.notification.date;
    if (handled.current === id) return;
    handled.current = id;
    const url = response.notification.request.content.data?.url;
    const checkin = checkinOfUrl(url);
    if (url === REMINDER_URL) {
      void nav.push('/subscription');
    } else if (checkin) {
      void nav.push({ pathname: '/progress', params: { checkin } });
    }
  }, [response, gate]);
  return null;
}

/**
 * Keeps the monthly check-ins scheduled from the log as it stands (src/data/checkin.ts): only after
 * a yes, while the app is open to this person, and only once notifications are allowed.
 */
function CheckinSync() {
  const { gate, checkin, reminder } = useAccess();
  const { loaded, installWeek, history, scoreOf, now } = useLog();
  useEffect(() => {
    if (!loaded) return;
    const on = gate === 'open' && checkin === true;
    const plans = on ? checkinPlans({ installWeek, scans: history.scans, stackEvents: history.stackEvents, scoreOf, now, nowOffset: offsetAt(now) }) : [];
    void syncCheckins(plans);
    // `reminder` changing can mean notifications were just allowed.
  }, [loaded, gate, checkin, reminder, installWeek, history, scoreOf, now]);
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
