/**
 * Every route, behind the gate the Access state keeps (D7 A): Welcome and onboarding until it is
 * done, the paywall until a plan is active, then the app. When the gate moves, the router leaves
 * any screen no longer open for the first screen of what is (`home`).
 *
 * The native stack redraws for two things only: a navigation, which waits for the running fades
 * (src/ui/nav.tsx), and a settled gate, which waits for them too. Nothing else in the Access state
 * (a purchase committed, plans reloaded, the clock) reaches it, because a redraw in the middle of a
 * fade drops and re-adds every screen's transition-progress listeners and iOS then warns
 * "Sending `onAnimatedValueUpdate` with no listeners registered" (src/ui/nav.tsx).
 */
import { Stack } from 'expo-router';
import { memo, useEffect, useState } from 'react';

import { transitionEnded, transitionStarted, whenIdle } from '../core/transitions';
import { useAccess } from '../data/Access';
import type { Gate } from '../data/accessStore';
import { homeOf, setDrawnGate } from './drawnGate';
import { colors } from './theme';

/** Sheets draw over the screen under them and animate themselves. */
const SHEETS = ['how/[code]', 'rule/[id]', 'check/[id]', 'report', 'sign-in', 'stack-score', 'bought'];
const SHEET_OPTIONS = { presentation: 'transparentModal', animation: 'none', contentStyle: { backgroundColor: 'transparent' } } as const;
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
  'onboarding/gender',
  'onboarding/scan',
  'onboarding/workouts',
  'onboarding/weekly',
  'onboarding/stopping',
  'onboarding/take',
  'onboarding/goal',
  'onboarding/why',
  'onboarding/long-term',
  'onboarding/plan',
  'onboarding/result',
  'onboarding/save',
  // A new phone, from Welcome's sign-in: until Welcome back's Continue finishes onboarding.
  'restoring',
  'welcome-back',
  'nothing-saved',
];
/** Onboarding's sheets: Welcome's sign-in. */
const ONBOARDING_SHEETS = ['onboarding/sign-in'];
/**
 * Open whatever the gate says: the reminder ask comes as a trial starts, and the paywall links here.
 * Account, signing out and deleting the account or the phone's data never wait for a plan (Apple's
 * guideline 5.1.1(v)): the paywall's footer opens them too.
 */
const ANYTIME = ['reminder', 'legal/index', 'legal/privacy', 'legal/terms', 'legal/what-leaves', 'legal/scores', 'legal/[topic]', 'account'];
/** The sheets that open whatever the gate says, from the paywall as well as from Profile and Account. */
const ANYTIME_SHEETS = ['delete-data', 'sign-out', 'delete-account'];

export function RootStack() {
  return <GatedStack gate={useSettledGate(useAccess().gate)} />;
}

/** Redraws only when the settled gate moves. */
export const GatedStack = memo(function GatedStack({ gate }: { gate: Gate }) {
  // Where a screen that is not open sends you: the first screen of what is.
  const home = homeOf(gate);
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
          <Stack.Screen key={name} name={name} options={SHEET_OPTIONS} />
        ))}
        {APP.map((name) => (
          <Stack.Screen key={name} name={name} />
        ))}
      </Stack.Protected>
      <Stack.Protected guard={gate === 'welcome'} redirectTo={home}>
        {ONBOARDING.map((name) => (
          <Stack.Screen key={name} name={name} />
        ))}
        {ONBOARDING_SHEETS.map((name) => (
          <Stack.Screen key={name} name={name} options={SHEET_OPTIONS} />
        ))}
      </Stack.Protected>
      <Stack.Protected guard={gate !== 'open'} redirectTo={home}>
        <Stack.Screen name="paywall" options={{ gestureEnabled: false }} />
      </Stack.Protected>
      {ANYTIME.map((name) => (
        <Stack.Screen key={name} name={name} />
      ))}
      {ANYTIME_SHEETS.map((name) => (
        <Stack.Screen key={name} name={name} options={SHEET_OPTIONS} />
      ))}
    </Stack>
  );
});

/**
 * The gate as the router sees it: a change waits for the running screen transition to end, so a
 * status that arrives mid-animation (a renewal, an expiry, a restore) never swaps screens out
 * from under it (src/core/transitions.ts). Links read it too (src/ui/drawnGate.ts).
 */
export function useSettledGate(gate: Gate): Gate {
  const [settled, setSettled] = useState(() => {
    setDrawnGate(gate);
    return gate;
  });
  useEffect(() => {
    if (gate === settled) return;
    let live = true;
    void whenIdle(() => {
      if (!live) return;
      setDrawnGate(gate);
      setSettled(gate);
    });
    return () => {
      live = false;
    };
  }, [gate, settled]);
  return settled;
}
