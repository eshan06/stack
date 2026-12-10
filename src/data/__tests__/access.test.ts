import AsyncStorage from '@react-native-async-storage/async-storage';

import { PLAN_IDS } from '../../core/plans';
import { endedAt, endedKind, FRESH, gateFor, loadAccess, OFFLINE_GRACE_MS, parseSavedAccess, saveAccess } from '../accessStore';
import { applyDevPass, devPassFromPath, loadDevPass, onDevPass, passAccess } from '../devPass';

const NOW = new Date(2026, 11, 7, 12).getTime();
const DAY = 24 * 60 * 60 * 1000;
const active = (expiresAt?: number) => ({ active: true, ever: true, productId: PLAN_IDS.yearly, expiresAt });

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('the gate', () => {
  it('shows Welcome until onboarding is done', () => {
    expect(gateFor({ onboarded: false, entitlement: active() }, NOW, true)).toBe('welcome');
  });

  it('shows the paywall without an active plan', () => {
    expect(gateFor({ onboarded: true, entitlement: { active: false, ever: false } }, NOW, true)).toBe('paywall');
  });

  it('opens the app while a plan is active', () => {
    expect(gateFor({ onboarded: true, entitlement: active() }, NOW, true)).toBe('open');
    expect(gateFor({ onboarded: true, entitlement: active(NOW + DAY) }, NOW, true)).toBe('open');
  });

  it("trusts the store's fresh answer that a plan ran out", () => {
    expect(gateFor({ onboarded: true, entitlement: active(NOW - 1) }, NOW, true)).toBe('paywall');
  });

  it('gives a remembered plan three days of grace offline, then the paywall', () => {
    expect(gateFor({ onboarded: true, entitlement: active(NOW - DAY) }, NOW, false)).toBe('open');
    expect(gateFor({ onboarded: true, entitlement: active(NOW - OFFLINE_GRACE_MS - 1) }, NOW, false)).toBe('paywall');
  });

  it("opens the app without a plan once the closed beta's paywall is skipped, and only after onboarding", () => {
    const none = { active: false, ever: false };
    const lapsed = { active: false, ever: true };
    expect(gateFor({ onboarded: true, entitlement: none }, NOW, true, true)).toBe('open');
    expect(gateFor({ onboarded: true, entitlement: lapsed }, NOW, true, true)).toBe('open');
    expect(gateFor({ onboarded: false, entitlement: none }, NOW, true, true)).toBe('welcome');
    expect(gateFor({ onboarded: true, entitlement: none }, NOW, true, false)).toBe('paywall');
  });
});

describe('saved access', () => {
  it('reads back what it saved', async () => {
    const saved = { ...FRESH, onboarded: true, kinds: ['bar' as const], entitlement: active(NOW), checkedAt: NOW, reminder: true };
    await saveAccess(saved);
    expect(await loadAccess()).toEqual({ ...saved, entitlement: { ...saved.entitlement, willRenew: undefined, trial: undefined } });
  });

  it('starts fresh from nothing or junk', async () => {
    expect(await loadAccess()).toEqual(FRESH);
    expect(parseSavedAccess('nope')).toEqual(FRESH);
    expect(parseSavedAccess({ onboarded: 'yes', kinds: ['bar', 'bar', 'x'], goals: ['lean', 'x', 'lean'], reminder: 1 })).toEqual({ ...FRESH, kinds: ['bar'], goals: ['lean'] });
    expect(parseSavedAccess({ workouts: 'sometimes', blockers: ['price', 'x', 'price', 'labels'] })).toEqual({ ...FRESH, blockers: ['price', 'labels'] });
  });

  it('keeps how often they train and what stops them, as onboarding v2 asks', async () => {
    const saved = { ...FRESH, onboarded: true, workouts: 'mid' as const, blockers: ['labels' as const, 'price' as const] };
    await saveAccess(saved);
    expect(await loadAccess()).toEqual(saved);
    expect(parseSavedAccess({ ...saved, workouts: 'high' }).workouts).toBe('high');
  });

  it('keeps the weekly target they committed to, and reads an older save or junk as not asked', async () => {
    const saved = { ...FRESH, onboarded: true, weekly: 5 as const };
    await saveAccess(saved);
    expect(await loadAccess()).toEqual(saved);
    expect(parseSavedAccess({ ...saved, weekly: 'all' }).weekly).toBe('all');
    expect(parseSavedAccess({ onboarded: true }).weekly).toBeNull();
    expect(parseSavedAccess({ onboarded: true, weekly: '5' }).weekly).toBeNull();
    expect(parseSavedAccess({ onboarded: true, weekly: 7 }).weekly).toBeNull();
  });

  it('keeps the gender and the why on this phone, and reads an older save or junk as not asked', async () => {
    const saved = { ...FRESH, onboarded: true, gender: 'female' as const, why: 'event' as const };
    await saveAccess(saved);
    expect(await loadAccess()).toEqual(saved);
    expect(parseSavedAccess({ ...saved, gender: 'unsaid' }).gender).toBe('unsaid');
    expect(parseSavedAccess({ onboarded: true })).toMatchObject({ gender: null, why: null });
    expect(parseSavedAccess({ onboarded: true, gender: 'other', why: 'fun' })).toMatchObject({ gender: null, why: null });
  });

  it('remembers a beta skip across launches, and reads anything else as not skipped', async () => {
    const saved = { ...FRESH, onboarded: true, betaSkipped: true };
    await saveAccess(saved);
    expect(await loadAccess()).toEqual(saved);
    expect(parseSavedAccess({ onboarded: true, betaSkipped: 'true' }).betaSkipped).toBe(false);
    expect(parseSavedAccess({ onboarded: true }).betaSkipped).toBe(false);
  });

  it("keeps the monthly check-in's answer, and reads an older save or junk as not asked", async () => {
    const saved = { ...FRESH, onboarded: true, reminder: true, checkin: true };
    await saveAccess(saved);
    expect(await loadAccess()).toEqual(saved);
    expect(parseSavedAccess({ ...saved, checkin: false }).checkin).toBe(false);
    expect(parseSavedAccess({ onboarded: true, reminder: true }).checkin).toBeNull();
    expect(parseSavedAccess({ onboarded: true, checkin: 'yes' }).checkin).toBeNull();
  });

  it('never reads an inactive status as active', () => {
    const parsed = parseSavedAccess({ onboarded: true, entitlement: { active: 'true', ever: true, expiresAt: NOW } });
    expect(parsed.entitlement).toEqual({ active: false, ever: true });
  });

  it('tells a lapsed trial from a lapsed plan', () => {
    const lapsed = { active: false, ever: true };
    expect(endedKind({ entitlement: lapsed, lastActive: { ...active(NOW), trial: true } })).toBe('trial');
    expect(endedKind({ entitlement: lapsed, lastActive: active(NOW) })).toBe('plan');
    expect(endedKind({ entitlement: lapsed, lastActive: null })).toBe('plan');
    expect(endedKind({ entitlement: { active: false, ever: false }, lastActive: null })).toBeNull();
    expect(endedKind({ entitlement: active(NOW), lastActive: null })).toBeNull();
  });
});

describe('when it ended', () => {
  const lapsed = { active: false, ever: true };
  it('gives the end date once it has passed', () => {
    expect(endedAt({ entitlement: lapsed, lastActive: { ...active(NOW - DAY), trial: true } }, NOW)).toBe(NOW - DAY);
  });
  it('gives none for an early end, an unknown one, or a plan still active', () => {
    expect(endedAt({ entitlement: lapsed, lastActive: active(NOW + DAY) }, NOW)).toBeNull();
    expect(endedAt({ entitlement: lapsed, lastActive: null }, NOW)).toBeNull();
    expect(endedAt({ entitlement: active(NOW + DAY), lastActive: active(NOW + DAY) }, NOW)).toBeNull();
  });
});

describe('development passes', () => {
  it('reads only stack://dev/<pass> links', () => {
    expect(devPassFromPath('stack://dev/open')).toBe('open');
    expect(devPassFromPath('/dev/ended')).toBe('ended');
    expect(devPassFromPath('dev/trial?x=1')).toBe('trial');
    expect(devPassFromPath('exp+stack://--/dev/fresh')).toBe('fresh');
    expect(devPassFromPath('stack://dev/expire')).toBe('expire');
    expect(devPassFromPath('stack://dev/free')).toBeNull();
    expect(devPassFromPath('stack://lookup/123')).toBeNull();
    expect(devPassFromPath('stack://devices/open')).toBeNull();
  });

  it('stands in for each state the app can be in', () => {
    const saved = { ...FRESH, kinds: ['powder' as const] };
    expect(gateFor(passAccess('open', saved, NOW), NOW, true)).toBe('open');
    expect(gateFor(passAccess('trial', saved, NOW), NOW, true)).toBe('open');
    expect(passAccess('trial', saved, NOW).entitlement).toMatchObject({ trial: true, expiresAt: NOW + 3 * DAY });
    const ended = passAccess('ended', saved, NOW);
    expect(gateFor(ended, NOW, true)).toBe('paywall');
    expect(endedKind(ended)).toBe('trial');
    expect(passAccess('open', saved, NOW).kinds).toEqual(['powder']);
    expect(passAccess('fresh', saved, NOW)).toEqual(FRESH);
    // expire acts on the real local store and leaves the saved state to it.
    expect(passAccess('expire', saved, NOW)).toBe(saved);
  });

  it('keeps a pass across launches until fresh, and tells listeners', async () => {
    const heard: string[] = [];
    const stop = onDevPass((p) => heard.push(p));
    await applyDevPass('ended');
    expect(await loadDevPass()).toBe('ended');
    await applyDevPass('fresh');
    expect(await loadDevPass()).toBeNull();
    stop();
    await applyDevPass('open');
    expect(heard).toEqual(['ended', 'fresh']);
  });
});
