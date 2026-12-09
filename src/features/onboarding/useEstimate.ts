/**
 * The onboarding estimate from the answers so far, the catalog and rules in use and today, for
 * "Your stack has great potential", the plan, the result and the paywall's phone (approved
 * onboarding v2 boards 10, 12, 13 and 14a).
 *
 * Finding a kind's typical product scores that kind's whole catalog against the catalog, which
 * takes a moment on a phone. So each kind's answer is kept for the same catalog, rules, avoid
 * list and day, and the early questions work one kind out each while the person reads
 * (warmNextKind), long before "What's in your stack?" says which kinds are needed.
 */
import { useMemo } from 'react';

import type { Catalog, SwapCategory } from '../../core/catalog';
import type { AvoidList } from '../../core/clean';
import { estimateFrom, SWAP_CATEGORY, typicalSwapFor, type Estimate, type TypicalSwap } from '../../core/estimate';
import { KINDS, type Kind } from '../../core/onboarding';
import type { Rules } from '../../core/rules';
import { whenIdle } from '../../core/transitions';
import { useAccess } from '../../data/Access';
import { useAppState } from '../../data/AppState';

export type { Estimate } from '../../core/estimate';

type Inputs = { avoid: AvoidList; catalog: Catalog; rules: Rules; day: string };

/** Every category with swaps, in question order: the order they are worked out ahead of time. */
const CATEGORIES = KINDS.map((k) => SWAP_CATEGORY[k]).filter((c): c is SwapCategory => c !== null);

let kept: { inputs: Inputs; pairs: Map<SwapCategory, TypicalSwap | null> } | null = null;

function dayOf(d: Date): string {
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

function same(a: Inputs, b: Inputs): boolean {
  return (
    a.catalog === b.catalog &&
    a.rules === b.rules &&
    a.day === b.day &&
    a.avoid.picked.join() === b.avoid.picked.join() &&
    a.avoid.switchedOff.join() === b.avoid.switchedOff.join()
  );
}

/** The kept answers for these inputs, started afresh when any of them changed. */
function keptFor(avoid: AvoidList, catalog: Catalog, rules: Rules, today: Date): Map<SwapCategory, TypicalSwap | null> {
  const inputs: Inputs = { avoid, catalog, rules, day: dayOf(today) };
  if (!kept || !same(kept.inputs, inputs)) kept = { inputs, pairs: new Map() };
  return kept.pairs;
}

function pairFor(category: SwapCategory, avoid: AvoidList, catalog: Catalog, rules: Rules, today: Date): TypicalSwap | null {
  const pairs = keptFor(avoid, catalog, rules, today);
  if (!pairs.has(category)) pairs.set(category, typicalSwapFor(category, catalog, rules, today, avoid));
  return pairs.get(category) ?? null;
}

/** The typical product of each kind picked, in question order, each worked out once for the same inputs. */
export function typicalPairs(kinds: readonly Kind[], avoid: AvoidList, catalog: Catalog, rules: Rules, today: Date): TypicalSwap[] {
  const out: TypicalSwap[] = [];
  for (const kind of KINDS) {
    const category = SWAP_CATEGORY[kind];
    if (!kinds.includes(kind) || category === null) continue;
    const pair = pairFor(category, avoid, catalog, rules, today);
    if (pair) out.push(pair);
  }
  return out;
}

/** Works out the first kind not yet known; false once every kind is. */
export function warmNextKind(avoid: AvoidList, catalog: Catalog, rules: Rules, today: Date): boolean {
  const pairs = keptFor(avoid, catalog, rules, today);
  const next = CATEGORIES.find((c) => !pairs.has(c));
  if (!next) return false;
  pairFor(next, avoid, catalog, rules, today);
  return true;
}

/** For tests: forget every kept answer. */
export function forgetTypicalPairs(): void {
  kept = null;
}

/**
 * A question's arrival: once its fade has ended, one more kind is worked out while it is read,
 * so the estimate is ready by the time it is shown.
 */
export function useWarmEstimate(): () => void {
  const { avoidList, catalog, rules } = useAppState();
  return () => void whenIdle(() => warmNextKind(avoidList, catalog, rules, new Date()));
}

/** The estimate from the kinds picked, or null when nothing can be estimated. */
export function useEstimate(): Estimate | null {
  const { kinds } = useAccess();
  const { avoidList, catalog, rules } = useAppState();
  // Today at midnight: a new day starts a new estimate.
  const day = new Date().setHours(0, 0, 0, 0);
  return useMemo(() => {
    const today = new Date(day);
    return estimateFrom(typicalPairs(kinds, avoidList, catalog, rules, today), today);
  }, [kinds, avoidList, catalog, rules, day]);
}
