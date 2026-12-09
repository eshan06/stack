import AsyncStorage from '@react-native-async-storage/async-storage';

import { KEYS } from '../storage';
import { createTelemetry, forgetAnalyticsId, type AnalyticsClient, type TelemetryDeps } from '../telemetry';

const SCAN = { name: 'scan', props: { mode: 'food', found: true } } as const;

/** Stand-ins for PostHog and Sentry that record what each was asked to do. */
function fakes(saved: boolean | null = null, keys = { analytics: true, crashes: true }) {
  const log: string[] = [];
  const sent: string[] = [];
  let choice = saved;
  let allowed: () => boolean = () => false;
  let optedOut = false;
  let analyticsLoads = 0;
  let crashLoads = 0;
  const client: AnalyticsClient = {
    capture: (name) => void sent.push(name),
    reset: () => void log.push('analytics reset'),
    optIn: async () => {
      optedOut = false;
      log.push('analytics in');
    },
    optOut: async () => {
      optedOut = true;
      log.push('analytics out');
    },
    get optedOut() {
      return optedOut;
    },
    dropUnsent: () => void log.push('analytics dropped unsent'),
  };
  const deps: TelemetryDeps = {
    analytics: keys.analytics
      ? async () => {
          analyticsLoads++;
          return client;
        }
      : null,
    crashes: keys.crashes
      ? async (a) => {
          crashLoads++;
          allowed = a;
          return { start: () => void log.push('crashes start'), stop: async () => void log.push('crashes stop') };
        }
      : null,
    forgetAnalyticsId,
    readChoice: async () => choice,
    saveChoice: async (on) => {
      choice = on;
    },
  };
  return {
    deps,
    log,
    sent,
    saved: () => choice,
    crashAllowed: () => allowed(),
    setOptedOut: (v: boolean) => (optedOut = v),
    loads: () => ({ analytics: analyticsLoads, crashes: crashLoads }),
  };
}

describe('share usage and crash reports', () => {
  it('is on by default: both start, and events are sent', async () => {
    const f = fakes();
    const t = createTelemetry(f.deps);
    const starting = t.start();
    t.track(SCAN);
    await starting;
    t.track(SCAN);
    expect(t.sharing()).toBe(true);
    expect(f.log).toEqual(['crashes start']);
    // The event from before the library loaded is sent once it has.
    expect(f.sent).toEqual(['scan', 'scan']);
    expect(f.crashAllowed()).toBe(true);
  });

  it('saved off: neither library starts at launch and nothing is sent', async () => {
    const f = fakes(false);
    const t = createTelemetry(f.deps);
    const starting = t.start();
    t.track(SCAN);
    await starting;
    t.track(SCAN);
    expect(t.sharing()).toBe(false);
    expect(f.loads()).toEqual({ analytics: 0, crashes: 0 });
    expect(f.sent).toEqual([]);
    expect(f.log).toEqual([]);
  });

  it('switched off: stops both, drops what was unsent, sends nothing more and remembers it', async () => {
    const f = fakes();
    const t = createTelemetry(f.deps);
    await t.start();
    await t.setSharing(false);
    t.track(SCAN);
    expect(f.log).toEqual(['crashes start', 'crashes stop', 'analytics out', 'analytics dropped unsent']);
    expect(f.sent).toEqual([]);
    expect(f.crashAllowed()).toBe(false);
    expect(f.saved()).toBe(false);
  });

  it('switched back on: starts both again and sends again', async () => {
    const f = fakes(false);
    const t = createTelemetry(f.deps);
    await t.start();
    await t.setSharing(true);
    t.track(SCAN);
    expect(f.log).toEqual(['crashes start']);
    expect(f.sent).toEqual(['scan']);
    expect(f.saved()).toBe(true);
  });

  it('opts the analytics library back in when it was left opted out', async () => {
    const f = fakes(true);
    f.setOptedOut(true);
    const t = createTelemetry(f.deps);
    await t.start();
    t.track(SCAN);
    expect(f.log).toContain('analytics in');
    expect(f.sent).toEqual(['scan']);
  });

  it('settles to the last of several fast taps', async () => {
    const f = fakes();
    const t = createTelemetry(f.deps);
    await t.start();
    void t.setSharing(false);
    void t.setSharing(true);
    await t.setSharing(false);
    t.track(SCAN);
    expect(t.sharing()).toBe(false);
    expect(f.sent).toEqual([]);
    expect(f.log.at(-1)).toBe('analytics dropped unsent');
    expect(f.saved()).toBe(false);
  });

  it('a choice made while the saved one is read wins', async () => {
    const f = fakes(true);
    const t = createTelemetry(f.deps);
    const starting = t.start();
    void t.setSharing(false);
    await starting;
    await t.setSharing(false);
    expect(t.sharing()).toBe(false);
    expect(f.loads()).toEqual({ analytics: 0, crashes: 0 });
  });

  it('delete my data keeps an opt-out, loads nothing and erases what PostHog saved', async () => {
    await AsyncStorage.clear();
    await AsyncStorage.multiSet([
      ['.posthog-rn-phc_test.json', '{"anonymousId":"old"}'],
      ['.posthog-rn.json', '{"anonymousId":"older"}'],
      ['.posthog-rn-logs-phc_test.json', '{}'],
      [KEYS.avoidList, '[]'],
    ]);
    const f = fakes(false);
    const t = createTelemetry(f.deps);
    await t.start();
    await t.reset();
    t.track(SCAN);
    expect(t.sharing()).toBe(false);
    expect(f.saved()).toBe(false);
    expect(f.sent).toEqual([]);
    expect(f.log).toEqual([]);
    expect(f.loads()).toEqual({ analytics: 0, crashes: 0 });
    expect(await AsyncStorage.getAllKeys()).toEqual([KEYS.avoidList]);
  });

  it('delete my data while on resets the ID of the running library and stays on', async () => {
    const f = fakes();
    const t = createTelemetry(f.deps);
    await t.start();
    await t.reset();
    expect(f.log).toEqual(['crashes start', 'analytics reset']);
    expect(t.sharing()).toBe(true);
    expect(f.saved()).toBeNull();
  });

  it('tells the switch when the choice changes', async () => {
    const f = fakes(false);
    const t = createTelemetry(f.deps);
    const seen: boolean[] = [];
    const stop = t.subscribe(() => seen.push(t.sharing()));
    await t.start();
    await t.setSharing(true);
    stop();
    await t.setSharing(false);
    expect(seen).toEqual([false, true]);
  });

  it('without keys: nothing loads, whatever the switch says', async () => {
    const f = fakes(null, { analytics: false, crashes: false });
    const t = createTelemetry(f.deps);
    await t.start();
    t.track(SCAN);
    await t.setSharing(false);
    await t.setSharing(true);
    expect(f.loads()).toEqual({ analytics: 0, crashes: 0 });
    expect(f.sent).toEqual([]);
  });
});
