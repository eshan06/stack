/**
 * Anonymous product analytics (PostHog) and crash reports (Sentry), each on only when the build
 * has its key: EXPO_PUBLIC_POSTHOG_KEY (with EXPO_PUBLIC_POSTHOG_HOST, default PostHog US) and
 * EXPO_PUBLIC_SENTRY_DSN. Without a key each is a no-op, and its library is never loaded.
 *
 * Nothing here names a person: events carry a random ID the library makes, never an account's,
 * no person profiles are made, IP addresses are not turned into places, and there is no
 * autocapture or session replay. Events are the beta's numbers (plan M6, "Tested by"): scans
 * per user per week, the not-found rate, onboarding, trial starts and subscriptions, and in the
 * closed beta how many skip the paywall. Onboarding records each screen twice, as it shows and as
 * it is left forward, so the beta shows where people stop.
 *
 * Privacy, "Share usage and crash reports" (board 13b) switches both off: off sends nothing to
 * PostHog or Sentry. The choice is kept on this phone and read before either starts, so with it
 * off neither library starts at launch. On is the default, as the policy says, and Delete my
 * data keeps the choice and only starts a new random ID.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { useSyncExternalStore } from 'react';

import type { OnboardingStep, WeeklyTarget } from '../core/onboarding';
import { KEYS, readJson, remove, writeJson } from './storage';

export type TelemetryEvent =
  | { name: 'scan'; props: { mode: 'food' | 'supplement'; found: boolean; source?: string; why?: 'not-found' | 'incomplete' | 'unscorable' | 'missing-data' } }
  | { name: 'onboarding_step'; props: { step: OnboardingStep; action: 'shown' | 'advanced' } }
  | { name: 'onboarding_answers'; props: { workouts: string | null; weekly: WeeklyTarget | null; goals: string[]; blockers: string[]; kinds: string[] } }
  | { name: 'paywall_viewed'; props: { variant: 'first' | 'ended'; trial: boolean } }
  | { name: 'paywall_skipped_beta'; props: { variant: 'first' | 'ended' } }
  | { name: 'purchase'; props: { plan: 'yearly' | 'monthly'; result: string; trial: boolean } }
  | { name: 'restore'; props: { where: 'welcome' | 'paywall' | 'subscription'; active: boolean } }
  | { name: 'trial_reminder'; props: { on: boolean; permission: string } }
  | { name: 'checkin'; props: { on: boolean; permission: string; where: 'ask' | 'profile' } }
  | { name: 'checkin_opened'; props: { scans: number; change: number | null } }
  /** Signing in, out or deleting the account: the provider and the outcome, never an id. */
  | { name: 'account'; props: { action: 'sign-in' | 'sign-out' | 'delete'; provider: 'apple' | 'google'; where?: 'onboarding' | 'profile' | 'welcome'; result: string } };

type Props = Record<string, unknown>;

/** The analytics library, as far as this file uses it. */
export type AnalyticsClient = {
  capture(name: string, props: Props): void;
  /** A new random ID, unconnected to the old one. */
  reset(): void;
  optIn(): Promise<void>;
  optOut(): Promise<void>;
  readonly optedOut: boolean;
  /** Forgets events captured but not yet sent. */
  dropUnsent(): void;
};

/** The crash reporter, as far as this file uses it. */
export type CrashReporter = { start(): void; stop(): Promise<void> };

export type TelemetryDeps = {
  /** Loads and makes the analytics client; null when the build has no key. */
  analytics: (() => Promise<AnalyticsClient>) | null;
  /** Loads the crash reporter, which asks `allowed` before each report; null when the build has no key. */
  crashes: ((allowed: () => boolean) => Promise<CrashReporter>) | null;
  /** Erases the analytics library's saved random ID without loading the library. */
  forgetAnalyticsId: () => Promise<void>;
  /** The saved choice; null when none was made. */
  readChoice: () => Promise<boolean | null>;
  /** Saves the choice; null forgets it, back to the default. */
  saveChoice: (on: boolean | null) => Promise<void>;
};

/** Events kept while the choice is read and the library loads; more than a launch makes is a fault. */
const MAX_EARLY = 100;

/**
 * Telemetry around its libraries, so the switch can be tested without them. Every change of the
 * switch queues one settle, which brings both libraries to the switch's state in turn, so fast
 * taps never leave them out of step with it.
 */
export function createTelemetry(deps: TelemetryDeps) {
  let started = false;
  let sharing = true;
  /** The switch moved before the saved choice was read: the newer choice wins. */
  let touched = false;
  let resetPending = false;
  let client: AnalyticsClient | null = null;
  let analyticsLive = false;
  let reporter: CrashReporter | null = null;
  let crashesLive = false;
  let early: { name: string; props: Props }[] | null = null;
  let queue: Promise<void> = Promise.resolve();
  const listeners = new Set<() => void>();

  const notify = () => listeners.forEach((l) => l());

  async function settleCrashes(want: boolean) {
    if (!deps.crashes) return;
    try {
      if (want && !crashesLive) {
        reporter ??= await deps.crashes(() => sharing);
        reporter.start();
        crashesLive = true;
      } else if (!want && crashesLive && reporter) {
        crashesLive = false;
        await reporter.stop();
      }
    } catch (e) {
      console.warn('crash reporting did not settle', e);
    }
  }

  async function settleAnalytics(want: boolean) {
    if (!deps.analytics) return;
    try {
      if (want) {
        client ??= await deps.analytics();
        if (client.optedOut) await client.optIn();
        if (resetPending) {
          client.reset();
          resetPending = false;
        }
        analyticsLive = true;
        const waiting = early ?? [];
        early = null;
        for (const e of waiting) client.capture(e.name, e.props);
      } else {
        analyticsLive = false;
        early = null;
        if (resetPending) {
          if (client) client.reset();
          else await deps.forgetAnalyticsId();
          resetPending = false;
        }
        if (client && !client.optedOut) {
          await client.optOut();
          client.dropUnsent();
        }
      }
    } catch (e) {
      early = null;
      console.warn('analytics did not settle', e);
    }
  }

  function settle(): Promise<void> {
    queue = queue.then(async () => {
      const want = sharing;
      await settleCrashes(want);
      await settleAnalytics(want);
    });
    return queue;
  }

  /** Waits for the library to load and the saved choice to be read, keeping events meanwhile. */
  function holdEvents() {
    if (deps.analytics && !analyticsLive) early ??= [];
  }

  return {
    /** Reads the saved choice, then starts what it allows. */
    start(): Promise<void> {
      if (started) return queue;
      started = true;
      holdEvents();
      return deps
        .readChoice()
        .catch(() => null)
        .then((saved) => {
          if (!touched) sharing = saved ?? true;
          if (!sharing) early = null;
          notify();
          return settle();
        });
    },

    track(event: TelemetryEvent): void {
      if (!sharing) return;
      if (analyticsLive && client) client.capture(event.name, event.props);
      else if (early && early.length < MAX_EARLY) early.push({ name: event.name, props: event.props });
    },

    sharing: () => sharing,

    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },

    /** The Privacy switch: saved on this phone, and applied at once. */
    setSharing(on: boolean): Promise<void> {
      touched = true;
      if (on !== sharing) {
        sharing = on;
        if (on) holdEvents();
        else early = null;
        notify();
      }
      const saved = deps.saveChoice(on).catch((e) => console.warn('could not save the sharing choice', e));
      return Promise.all([saved, started ? settle() : null]).then(() => undefined);
    },

    /** "Delete my data": the next event, or at once if sharing is off, starts a new random ID. The choice stays as it was. */
    reset(): Promise<void> {
      resetPending = true;
      return started ? settle() : Promise.resolve();
    },
  };
}

const version = Constants.expoConfig?.version ?? 'unknown';
const posthogKey = process.env.EXPO_PUBLIC_POSTHOG_KEY?.trim();
const sentryDsn = process.env.EXPO_PUBLIC_SENTRY_DSN?.trim();

/** Everything PostHog saved (its random ID included), which lives in AsyncStorage as `.posthog-rn...` keys. */
export async function forgetAnalyticsId(): Promise<void> {
  const stored = await AsyncStorage.getAllKeys();
  await remove(...stored.filter((k) => k.startsWith('.posthog-rn')));
}

const telemetry = createTelemetry({
  analytics: posthogKey
    ? async () => {
        const { PostHog, PostHogPersistedProperty } = await import('posthog-react-native');
        const client = new PostHog(posthogKey, {
          host: process.env.EXPO_PUBLIC_POSTHOG_HOST?.trim() || 'https://us.i.posthog.com',
          customStorage: AsyncStorage,
          personProfiles: 'never',
          disableGeoip: true,
          captureAppLifecycleEvents: true,
          enableSessionReplay: false,
        });
        return {
          capture: (name, props) => client.capture(name, { ...props, app_version: version } as never),
          reset: () => client.reset(),
          optIn: () => client.optIn(),
          optOut: () => client.optOut(),
          get optedOut() {
            return client.optedOut;
          },
          // Opting out only stops new events; ones still queued would go at the next flush.
          dropUnsent: () => client.setPersistedProperty(PostHogPersistedProperty.Queue, null),
        };
      }
    : null,
  crashes: sentryDsn
    ? async (allowed) => {
        const Sentry = await import('@sentry/react-native');
        return {
          start: () =>
            Sentry.init({
              dsn: sentryDsn,
              release: `stack@${version}`,
              sendDefaultPii: false,
              tracesSampleRate: 0,
              attachScreenshot: false,
              // Between the switch going off and the reporter closing, a report is dropped here.
              beforeSend: (event) => (allowed() ? event : null),
            }),
          stop: () => Sentry.close(),
        };
      }
    : null,
  forgetAnalyticsId,
  readChoice: async () => {
    const saved = await readJson<{ share?: unknown }>(KEYS.telemetry);
    return typeof saved?.share === 'boolean' ? saved.share : null;
  },
  saveChoice: (on) => (on === null ? remove(KEYS.telemetry) : writeJson(KEYS.telemetry, { share: on })),
});

export function startTelemetry(): void {
  void telemetry.start();
}

export function track(event: TelemetryEvent): void {
  telemetry.track(event);
}

/** "Delete my data": a new random ID, unconnected to the old one. The sharing choice stays as it was. */
export function resetTelemetry(): void {
  void telemetry.reset();
}

/** Privacy, "Share usage and crash reports": the switch's state and its setter. */
export function useShareReports(): [boolean, (on: boolean) => void] {
  const on = useSyncExternalStore(telemetry.subscribe, telemetry.sharing);
  return [on, (next) => void telemetry.setSharing(next)];
}
