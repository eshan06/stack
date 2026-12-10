/**
 * What the phone remembers about getting in: whether onboarding is done, its answers, and the
 * last subscription status the store gave, so the right first screen shows at once, even offline.
 * The store's own answer always wins once it arrives.
 */
import {
  isBlocker,
  isGender,
  isGoal,
  isKind,
  isWeeklyTarget,
  isWhy,
  isWorkouts,
  type Blocker,
  type Gender,
  type Goal,
  type Kind,
  type WeeklyTarget,
  type Why,
  type Workouts,
} from '../core/onboarding';
import type { Entitlement } from '../core/plans';
import { NO_ENTITLEMENT } from '../core/plans';
import { KEYS, readJson, writeJson } from './storage';

export type SavedAccess = {
  onboarded: boolean;
  /** "What's in your stack?" answers; empty for "Nothing yet". */
  kinds: Kind[];
  /** "What are you after?" answers; empty for "Just the scores". */
  goals: Goal[];
  /** "How often do you train?": null until answered. */
  workouts: Workouts | null;
  /** "How many labels a week?": null until answered, and for anyone onboarded before it was asked. */
  weekly: WeeklyTarget | null;
  /** "What's stopping you?" answers. */
  blockers: Blocker[];
  /** "Which fits you?": null until answered. On this phone only: never backed up or sent. */
  gender: Gender | null;
  /** "Why does it matter to you?": null until answered. On this phone only, like the gender. */
  why: Why | null;
  /** The store's last answer, and when it gave it. */
  entitlement: Entitlement;
  checkedAt: number | null;
  /** The last active status seen, for "Your free trial is up" against "Your plan has ended". */
  lastActive: Entitlement | null;
  /** The trial reminder: null until asked, then the person's answer. */
  reminder: boolean | null;
  /**
   * "Skip for now (beta)" was tapped on the paywall, in a closed beta build (src/data/closedBeta.ts).
   * It opens the app for this install only while the build is still the closed beta, so an App
   * Store build installed over a TestFlight one shows the paywall again.
   */
  betaSkipped: boolean;
  /** The monthly check-in: null until asked, then the person's answer; it comes only after a yes. */
  checkin: boolean | null;
};

export const FRESH: SavedAccess = {
  onboarded: false,
  kinds: [],
  goals: [],
  workouts: null,
  weekly: null,
  blockers: [],
  gender: null,
  why: null,
  entitlement: NO_ENTITLEMENT,
  checkedAt: null,
  lastActive: null,
  reminder: null,
  betaSkipped: false,
  checkin: null,
};

/** Offline, a subscription the store last called active counts for this long past its end date. */
export const OFFLINE_GRACE_MS = 3 * 24 * 60 * 60 * 1000;

export type Gate = 'welcome' | 'paywall' | 'open';

/**
 * Welcome until onboarding is done (or a purchase is restored), then the paywall until the
 * subscription is active. `fresh` says the status came from the store just now; a remembered
 * one gets the offline grace, so a renewal the phone has not heard about yet never locks anyone out.
 * `betaSkip` says the paywall was skipped in a closed beta build, which opens the app without a plan.
 */
export function gateFor(saved: Pick<SavedAccess, 'onboarded' | 'entitlement'>, now: number, fresh: boolean, betaSkip = false): Gate {
  if (!saved.onboarded) return 'welcome';
  if (betaSkip) return 'open';
  const e = saved.entitlement;
  if (!e.active) return 'paywall';
  if (e.expiresAt === undefined) return 'open';
  return e.expiresAt + (fresh ? 0 : OFFLINE_GRACE_MS) > now ? 'open' : 'paywall';
}

function entitlementFrom(v: unknown): Entitlement {
  if (!v || typeof v !== 'object') return NO_ENTITLEMENT;
  const e = v as Record<string, unknown>;
  const num = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? x : undefined);
  const bool = (x: unknown) => (typeof x === 'boolean' ? x : undefined);
  if (e.active !== true) return { active: false, ever: e.ever === true };
  return {
    active: true,
    ever: true,
    productId: typeof e.productId === 'string' ? e.productId : undefined,
    expiresAt: num(e.expiresAt),
    willRenew: bool(e.willRenew),
    trial: bool(e.trial),
  };
}

export function parseSavedAccess(raw: unknown): SavedAccess {
  if (!raw || typeof raw !== 'object') return FRESH;
  const s = raw as Record<string, unknown>;
  const kinds = Array.isArray(s.kinds) ? [...new Set(s.kinds.filter(isKind))] : [];
  const goals = Array.isArray(s.goals) ? [...new Set(s.goals.filter(isGoal))] : [];
  const blockers = Array.isArray(s.blockers) ? [...new Set(s.blockers.filter(isBlocker))] : [];
  const lastActive = s.lastActive ? entitlementFrom(s.lastActive) : null;
  return {
    onboarded: s.onboarded === true,
    kinds,
    goals,
    workouts: isWorkouts(s.workouts) ? s.workouts : null,
    weekly: isWeeklyTarget(s.weekly) ? s.weekly : null,
    blockers,
    gender: isGender(s.gender) ? s.gender : null,
    why: isWhy(s.why) ? s.why : null,
    entitlement: entitlementFrom(s.entitlement),
    checkedAt: typeof s.checkedAt === 'number' ? s.checkedAt : null,
    lastActive: lastActive?.active ? lastActive : null,
    reminder: typeof s.reminder === 'boolean' ? s.reminder : null,
    betaSkipped: s.betaSkipped === true,
    checkin: typeof s.checkin === 'boolean' ? s.checkin : null,
  };
}

export async function loadAccess(): Promise<SavedAccess> {
  return parseSavedAccess(await readJson(KEYS.access));
}

export async function saveAccess(saved: SavedAccess): Promise<void> {
  await writeJson(KEYS.access, saved);
}

/**
 * When the lapsed trial or plan ended, for "It ended Dec 21.": the last active status's end date,
 * if it has passed. Null when unknown, or when it ended early (a refund, or a test expiry).
 */
export function endedAt(saved: Pick<SavedAccess, 'entitlement' | 'lastActive'>, now: number): number | null {
  if (endedKind(saved) === null) return null;
  const end = saved.lastActive?.expiresAt;
  return end !== undefined && end <= now ? end : null;
}

/** The ended-paywall's headline: a lapsed trial, a lapsed plan, or neither known. */
export function endedKind(saved: Pick<SavedAccess, 'entitlement' | 'lastActive'>): 'trial' | 'plan' | null {
  if (saved.entitlement.active || !saved.entitlement.ever) return null;
  return saved.lastActive?.trial ? 'trial' : 'plan';
}
