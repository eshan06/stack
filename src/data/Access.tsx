/**
 * Getting in (D7 A, a hard paywall after onboarding): which part of the app is open, the two plans
 * as the store prices them, buying, restoring and the trial reminder. The root layout shows
 * Welcome, the paywall or the app from `gate` (src/app/_layout.tsx).
 *
 * The phone's last known status opens the right screen at once; the store's answer follows and
 * wins. The store is asked again when the app comes back to the front and whenever it reports
 * a change (a renewal, a cancellation, a refund).
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState as RNAppState } from 'react-native';

import type { BackupAnswers } from '../core/backup';
import type { Blocker, Gender, Goal, Kind, WeeklyTarget, Why, Workouts } from '../core/onboarding';
import { planOf, type Entitlement, type PlanKey, type Plans } from '../core/plans';
import { CLOSED_BETA } from './closedBeta';
import { endedAt, endedKind, FRESH, gateFor, loadAccess, saveAccess, type Gate, type SavedAccess } from './accessStore';
import { clearDevPass, isLocalStoreAction, loadDevPass, onDevPass, passAccess, type DevPass } from './devPass';
import { subscriptionStore, type PurchaseResult } from './purchases';
import { runPurchase } from './runPurchase';
import { track } from './telemetry';
import { askPermission, permission, reminderPlan, syncReminder } from './trialReminder';

export type PlansState = { state: 'loading' } | { state: 'ready'; plans: Plans } | { state: 'unavailable' };

type Access = {
  ready: boolean;
  gate: Gate;
  onboarded: boolean;
  kinds: Kind[];
  goals: Goal[];
  workouts: Workouts | null;
  /** "How many labels a week?": null until answered. */
  weekly: WeeklyTarget | null;
  blockers: Blocker[];
  /** "Which fits you?": null until answered. On this phone only: never in the backup or analytics. */
  gender: Gender | null;
  /** "Why does it matter to you?": null until answered. On this phone only, like the gender. */
  why: Why | null;
  entitlement: Entitlement;
  /** Set when the paywall shows because a trial or plan lapsed. */
  ended: 'trial' | 'plan' | null;
  /** When it lapsed, if known. */
  endedAt: number | null;
  /** The trial reminder: null until asked. */
  reminder: boolean | null;
  /** The monthly check-in: null until asked; it comes only after a yes. */
  checkin: boolean | null;
  plans: PlansState;
  reloadPlans: () => void;
  setKinds: (kinds: Kind[]) => void;
  setGoals: (goals: Goal[]) => void;
  setWorkouts: (workouts: Workouts) => void;
  setWeekly: (weekly: WeeklyTarget) => void;
  setBlockers: (blockers: Blocker[]) => void;
  setGender: (gender: Gender) => void;
  setWhy: (why: Why) => void;
  /** The last onboarding step: from here the app opens on the paywall, not Welcome. */
  finishOnboarding: () => void;
  /**
   * Buys a plan. On success the new status is returned but not yet applied, so the paywall can
   * move to the reminder ask before the app opens behind it; it then calls `commit`.
   */
  purchase: (plan: PlanKey) => Promise<{ result: PurchaseResult; entitlement: Entitlement | null }>;
  commit: (entitlement: Entitlement) => void;
  /** Null when the store could not be reached. */
  restore: (where: 'welcome' | 'paywall' | 'subscription') => Promise<Entitlement | null>;
  manage: () => Promise<void>;
  /** Turns the reminder on (asking for notifications the first time) or off; returns the permission. */
  setReminder: (on: boolean) => Promise<'granted' | 'denied' | 'undetermined'>;
  /** The same for the monthly check-in; the reminder ask sets both with one prompt. */
  setCheckin: (on: boolean, where: 'ask' | 'profile') => Promise<'granted' | 'denied' | 'undetermined'>;
  /** "Delete my data": forgets the onboarding answers and the notification answers. */
  forgetAnswers: () => Promise<void>;
  /** A closed beta build (TestFlight), where the paywall can be skipped until the store sells plans. */
  closedBeta: boolean;
  /**
   * The paywall's "Skip for now (beta)": opens the app for this install, remembered across launches,
   * without a plan, a trial or a trial reminder. Does nothing outside a closed beta build.
   */
  skipPaywall: () => void;
  /** Sets the onboarding answers from a backup (src/data/account/). */
  restoreAnswers: (answers: BackupAnswers) => void;
  /** Ties the subscription to the signed-in account, or to no one on sign-out, then asks the store again. */
  identify: (accountId: string | null) => Promise<void>;
};

const Context = createContext<Access | null>(null);

export function AccessProvider({ children }: { children: ReactNode }) {
  const store = useMemo(() => subscriptionStore(), []);
  const [saved, setSaved] = useState<SavedAccess>(FRESH);
  const [ready, setReady] = useState(false);
  const [fresh, setFresh] = useState(false);
  const [plans, setPlans] = useState<PlansState>({ state: 'loading' });
  const [now, setNow] = useState(() => Date.now());
  const devPass = useRef<DevPass | null>(null);
  // A purchase in flight: the store's own change report must not open the app under the paywall.
  const holding = useRef(false);

  const update = useCallback((change: (s: SavedAccess) => SavedAccess) => {
    setSaved((s) => {
      const next = change(s);
      void saveAccess(next);
      return next;
    });
  }, []);

  const applyEntitlement = useCallback(
    (e: Entitlement) => {
      setFresh(true);
      setNow(Date.now());
      update((s) => ({ ...s, entitlement: e, checkedAt: Date.now(), lastActive: e.active ? e : s.lastActive }));
    },
    [update],
  );

  const refresh = useCallback(async () => {
    if (devPass.current || holding.current) return;
    try {
      const e = await store.status();
      if (!holding.current && !devPass.current) applyEntitlement(e);
    } catch (err) {
      console.warn('subscription status unavailable', err);
      setNow(Date.now());
    }
  }, [store, applyEntitlement]);

  const reloadPlans = useCallback(() => {
    setPlans({ state: 'loading' });
    store
      .plans()
      .then((p) => setPlans(p ? { state: 'ready', plans: p } : { state: 'unavailable' }))
      .catch((err) => {
        console.warn('plans unavailable', err);
        setPlans({ state: 'unavailable' });
      });
  }, [store]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const [loaded, pass] = await Promise.all([loadAccess(), __DEV__ ? loadDevPass() : Promise.resolve(null)]);
      if (cancelled) return;
      devPass.current = pass;
      setSaved(pass ? passAccess(pass, loaded, Date.now()) : loaded);
      setReady(true);
      reloadPlans();
      void refresh();
    })();
    return () => {
      cancelled = true;
    };
  }, [refresh, reloadPlans]);

  useEffect(() => store.onChange(() => void refresh().then(reloadPlans)), [store, refresh, reloadPlans]);

  useEffect(() => {
    const sub = RNAppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh();
    });
    return () => sub.remove();
  }, [refresh]);

  useEffect(() => {
    if (!__DEV__) return;
    return onDevPass((pass) => {
      const real = isLocalStoreAction(pass);
      devPass.current = real ? null : pass;
      setFresh(true);
      setNow(Date.now());
      update((s) => passAccess(pass, s, Date.now()));
      if (real) void refresh().then(reloadPlans);
    });
  }, [update, refresh, reloadPlans]);

  // A remembered status that is about to run out re-checks itself at its end date.
  useEffect(() => {
    const end = saved.entitlement.active ? saved.entitlement.expiresAt : undefined;
    if (end === undefined) return;
    const wait = end - Date.now() + 1000;
    if (wait <= 0 || wait > 2 ** 31 - 1) return;
    const timer = setTimeout(() => {
      setNow(Date.now());
      void refresh();
    }, wait);
    return () => clearTimeout(timer);
  }, [saved.entitlement, refresh]);

  // Keeps the scheduled reminder in step with the subscription and the person's answer.
  useEffect(() => {
    if (!ready || plans.state !== 'ready') return;
    const key = planOf(saved.entitlement.productId);
    const product = key ? plans.plans[key] : null;
    void syncReminder(saved.reminder ? reminderPlan(saved.entitlement, product, Date.now()) : null);
  }, [ready, plans, saved.entitlement, saved.reminder]);

  const leaveDevPass = useCallback(async () => {
    if (!devPass.current) return;
    devPass.current = null;
    await clearDevPass();
  }, []);

  const purchase = useCallback(
    async (plan: PlanKey) => {
      holding.current = true;
      const trial = plans.state === 'ready' && plans.plans[plan].trial !== null;
      const outcome = await runPurchase(store, plan);
      if (outcome.entitlement) await leaveDevPass();
      else holding.current = false;
      track({ name: 'purchase', props: { plan, result: outcome.result, trial } });
      if (outcome.result === 'purchased' && !outcome.entitlement) void refresh();
      return outcome;
    },
    [store, plans, leaveDevPass, refresh],
  );

  const commit = useCallback(
    (e: Entitlement) => {
      holding.current = false;
      applyEntitlement(e);
      reloadPlans();
    },
    [applyEntitlement, reloadPlans],
  );

  const restore = useCallback(
    async (where: 'welcome' | 'paywall' | 'subscription') => {
      try {
        const e = await store.restore();
        track({ name: 'restore', props: { where, active: e.active } });
        if (e.active) await leaveDevPass();
        if (!devPass.current) {
          if (e.active && where === 'welcome') update((s) => ({ ...s, onboarded: true }));
          applyEntitlement(e);
        }
        reloadPlans();
        return e;
      } catch (err) {
        console.warn('restore failed', err);
        return null;
      }
    },
    [store, update, applyEntitlement, leaveDevPass, reloadPlans],
  );

  const manage = useCallback(async () => {
    try {
      await store.manage();
    } finally {
      void refresh();
    }
  }, [store, refresh]);

  const setReminder = useCallback(
    async (on: boolean) => {
      let status = await permission().catch(() => 'undetermined' as const);
      if (on && status === 'undetermined') status = await askPermission().catch(() => 'denied' as const);
      update((s) => ({ ...s, reminder: on }));
      track({ name: 'trial_reminder', props: { on, permission: status } });
      return status;
    },
    [update],
  );

  const setCheckin = useCallback(
    async (on: boolean, where: 'ask' | 'profile') => {
      let status = await permission().catch(() => 'undetermined' as const);
      if (on && status === 'undetermined') status = await askPermission().catch(() => 'denied' as const);
      update((s) => ({ ...s, checkin: on }));
      track({ name: 'checkin', props: { on, permission: status, where } });
      return status;
    },
    [update],
  );

  const setKinds = useCallback((kinds: Kind[]) => update((s) => ({ ...s, kinds })), [update]);
  const setGoals = useCallback((goals: Goal[]) => update((s) => ({ ...s, goals })), [update]);
  const setWorkouts = useCallback((workouts: Workouts) => update((s) => ({ ...s, workouts })), [update]);
  const setWeekly = useCallback((weekly: WeeklyTarget) => update((s) => ({ ...s, weekly })), [update]);
  const setBlockers = useCallback((blockers: Blocker[]) => update((s) => ({ ...s, blockers })), [update]);
  const setGender = useCallback((gender: Gender) => update((s) => ({ ...s, gender })), [update]);
  const setWhy = useCallback((why: Why) => update((s) => ({ ...s, why })), [update]);
  const finishOnboarding = useCallback(() => update((s) => ({ ...s, onboarded: true })), [update]);
  const forgetAnswers = useCallback(async () => {
    update((s) => ({ ...s, kinds: [], goals: [], workouts: null, weekly: null, blockers: [], gender: null, why: null, reminder: null, checkin: null }));
  }, [update]);
  const restoreAnswers = useCallback(
    (a: BackupAnswers) => update((s) => ({ ...s, kinds: a.kinds, goals: a.goals, workouts: a.workouts, weekly: a.weekly, blockers: a.blockers })),
    [update],
  );
  const identify = useCallback(
    async (accountId: string | null) => {
      try {
        await store.identify(accountId);
      } catch (err) {
        console.warn('subscription account not changed', err);
      }
      await refresh();
    },
    [store, refresh],
  );

  const skipPaywall = useCallback(() => {
    if (CLOSED_BETA) update((s) => ({ ...s, betaSkipped: true }));
  }, [update]);

  const gate = gateFor(saved, now, fresh, CLOSED_BETA && saved.betaSkipped);
  const value = useMemo<Access>(
    () => ({
      ready,
      gate,
      onboarded: saved.onboarded,
      kinds: saved.kinds,
      goals: saved.goals,
      workouts: saved.workouts,
      weekly: saved.weekly,
      blockers: saved.blockers,
      gender: saved.gender,
      why: saved.why,
      entitlement: saved.entitlement,
      ended: endedKind(saved),
      endedAt: endedAt(saved, now),
      reminder: saved.reminder,
      checkin: saved.checkin,
      plans,
      reloadPlans,
      setKinds,
      setGoals,
      setWorkouts,
      setWeekly,
      setBlockers,
      setGender,
      setWhy,
      finishOnboarding,
      purchase,
      commit,
      restore,
      manage,
      setReminder,
      setCheckin,
      forgetAnswers,
      closedBeta: CLOSED_BETA,
      skipPaywall,
      restoreAnswers,
      identify,
    }),
    [
      ready,
      gate,
      saved,
      now,
      plans,
      reloadPlans,
      setKinds,
      setGoals,
      setWorkouts,
      setWeekly,
      setBlockers,
      setGender,
      setWhy,
      finishOnboarding,
      purchase,
      commit,
      restore,
      manage,
      setReminder,
      setCheckin,
      forgetAnswers,
      skipPaywall,
      restoreAnswers,
      identify,
    ],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useAccess(): Access {
  const value = useContext(Context);
  if (!value) throw new Error('useAccess needs AccessProvider');
  return value;
}
