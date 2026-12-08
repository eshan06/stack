/**
 * The onboarding estimate (approved M6 board 5) from the answers so far, the catalog and rules in
 * use and today, for the estimate screen and the paywall's banner (6a).
 *
 * Finding the typical products scores the whole catalog once per kind, so the result is kept for
 * the same inputs: the estimate screen and the paywall after it share one run, and the goal
 * question warms it while the person reads.
 */
import { useMemo } from 'react';

import type { Catalog } from '../../core/catalog';
import type { AvoidList } from '../../core/clean';
import { estimateFrom, typicalSwaps, type Estimate, type TypicalSwap } from '../../core/estimate';
import type { Kind } from '../../core/onboarding';
import type { Rules } from '../../core/rules';
import { useAccess } from '../../data/Access';
import { useAppState } from '../../data/AppState';

export type { Estimate } from '../../core/estimate';

type Inputs = { kinds: readonly Kind[]; avoid: AvoidList; catalog: Catalog; rules: Rules; day: string };

let last: { inputs: Inputs; pairs: TypicalSwap[] } | null = null;

function dayOf(d: Date): string {
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

function same(a: Inputs, b: Inputs): boolean {
  return (
    a.catalog === b.catalog &&
    a.rules === b.rules &&
    a.day === b.day &&
    a.kinds.join() === b.kinds.join() &&
    a.avoid.picked.join() === b.avoid.picked.join() &&
    a.avoid.switchedOff.join() === b.avoid.switchedOff.join()
  );
}

/** The typical product of each kind against its top swap, worked out once for the same inputs. */
export function typicalPairs(kinds: readonly Kind[], avoid: AvoidList, catalog: Catalog, rules: Rules, today: Date): TypicalSwap[] {
  const inputs: Inputs = { kinds: [...kinds], avoid, catalog, rules, day: dayOf(today) };
  if (last && same(last.inputs, inputs)) return last.pairs;
  const pairs = typicalSwaps(kinds, catalog, rules, today, avoid);
  last = { inputs, pairs };
  return pairs;
}

/** Works the typical products out ahead of the estimate screen. */
export function useWarmEstimate(): () => void {
  const { kinds } = useAccess();
  const { avoidList, catalog, rules } = useAppState();
  return () => void typicalPairs(kinds, avoidList, catalog, rules, new Date());
}

/** The estimate from the answers, or null when nothing can be estimated. */
export function useEstimate(): Estimate | null {
  const { kinds, goals } = useAccess();
  const { avoidList, catalog, rules } = useAppState();
  // Today at midnight: a new day starts a new estimate.
  const day = new Date().setHours(0, 0, 0, 0);
  return useMemo(() => {
    const today = new Date(day);
    return estimateFrom(typicalPairs(kinds, avoidList, catalog, rules, today), goals, rules, avoidList, today);
  }, [kinds, goals, avoidList, catalog, rules, day]);
}
