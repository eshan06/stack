/**
 * Development builds only: stack://dev/<name> sets a stand-in subscription status, so tests and
 * hand checks can reach any state without buying anything. Release builds ignore the link
 * (src/app/+native-intent.tsx) and never read the stand-in.
 *   open   onboarding done, an active plan: the app as a subscriber sees it (every older flow)
 *   trial  onboarding done, a yearly trial ending in 3 days, for Subscription
 *   ended  onboarding done, a free trial that lapsed yesterday: the "Your free trial is up" paywall
 *   fresh  everything forgotten, local test purchases too: Welcome, as on a new phone
 *   cancel no stand-in: the real local test subscription stops renewing, as cancelling in
 *          Settings does (Apple's own sheet needs a signed-in Apple Account on the simulator)
 *   expire no stand-in: the real local test subscription ends now, for the ended paywall
 * The last three act on the simulator's local StoreKit testing (modules/store-kit), so a flow
 * that buys a plan can run again and again.
 */
import { storeKit } from '../../modules/store-kit';
import { ALL_PLAN_IDS, PLAN_IDS, type Entitlement } from '../core/plans';
import { FRESH, type SavedAccess } from './accessStore';
import { KEYS, readJson, remove, writeJson } from './storage';

export const DEV_PASSES = ['open', 'trial', 'ended', 'fresh', 'cancel', 'expire'] as const;
export type DevPass = (typeof DEV_PASSES)[number];

export function isDevPass(v: unknown): v is DevPass {
  return typeof v === 'string' && (DEV_PASSES as readonly string[]).includes(v);
}

const DAY = 24 * 60 * 60 * 1000;

/** The saved access a pass stands for, keeping the onboarding answers unless it is `fresh`. */
export function passAccess(pass: DevPass, saved: SavedAccess, now: number): SavedAccess {
  const yearly = PLAN_IDS.yearly;
  const trial: Entitlement = { active: true, ever: true, productId: yearly, trial: true, willRenew: true, expiresAt: now + 3 * DAY };
  switch (pass) {
    case 'fresh':
      return FRESH;
    case 'cancel':
    case 'expire':
      return saved;
    case 'open':
      return { ...saved, onboarded: true, entitlement: { active: true, ever: true, productId: yearly, trial: false, willRenew: true }, checkedAt: now };
    case 'trial':
      return { ...saved, onboarded: true, entitlement: trial, lastActive: trial, checkedAt: now };
    case 'ended':
      return { ...saved, onboarded: true, entitlement: { active: false, ever: true }, lastActive: { ...trial, expiresAt: now - DAY }, checkedAt: now };
  }
}

/** "stack://dev/<name>" to its pass, or null for any other link. */
export function devPassFromPath(path: string): DevPass | null {
  const m = /^(?:[a-z][a-z0-9+.-]*:\/\/)?\/?(?:--\/)?dev\/([a-z]+)\/?(?:[?#].*)?$/i.exec(path.trim());
  const name = m?.[1].toLowerCase();
  return isDevPass(name) ? name : null;
}

/** The links that act on the simulator's local test purchases, leaving no stand-in. */
export function isLocalStoreAction(pass: DevPass): pass is 'fresh' | 'cancel' | 'expire' {
  return pass === 'fresh' || pass === 'cancel' || pass === 'expire';
}

type Listener = (pass: DevPass) => void;
const listeners = new Set<Listener>();

export function onDevPass(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Saves the pass (so a relaunch keeps it) and tells the Access state. */
export async function applyDevPass(pass: DevPass): Promise<void> {
  if (isLocalStoreAction(pass)) {
    await remove(KEYS.devPass);
    await storeKit?.localTesting(pass === 'fresh' ? 'reset' : pass, ALL_PLAN_IDS).catch(() => false);
  } else {
    await writeJson(KEYS.devPass, pass);
  }
  for (const l of listeners) l(pass);
}

export async function loadDevPass(): Promise<DevPass | null> {
  const v = await readJson<unknown>(KEYS.devPass);
  return isDevPass(v) ? v : null;
}

export async function clearDevPass(): Promise<void> {
  await remove(KEYS.devPass);
}
