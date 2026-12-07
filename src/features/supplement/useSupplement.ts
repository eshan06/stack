/**
 * One supplement's result, worked out on the phone from the label and the rules in use: the
 * Clean score (from the panel's nutrients and other ingredients), the five safety checks, and
 * the line under the score. Nothing here is stored; a rules change shows on the next launch.
 */
import { useMemo } from 'react';

import { computeClean, isPersonal, type CleanResult } from '../../core/clean';
import { isUnscorable } from '../../core/gains';
import { computeSafety, supplementVerdict, type SafetyCard } from '../../core/safety';
import { cleanInputFromSupplement } from '../../core/supplement';
import { useAppState, type SupplementEntry } from '../../data/AppState';

export type SupplementResult = {
  entry: SupplementEntry;
  /** Null when the label has neither nutrients nor an ingredient list to score. */
  clean: CleanResult | null;
  card: SafetyCard;
  verdict: string;
  personal: boolean;
};

export function useSupplement(key: string | undefined): SupplementResult | null {
  const { findSupplement, rules, avoidList } = useAppState();
  const entry = key ? findSupplement(key) : null;
  return useMemo(() => {
    if (!entry) return null;
    const card = computeSafety(entry.label, rules.safety);
    if (!card) return null;
    const scored = computeClean(cleanInputFromSupplement(entry.label), rules.clean, avoidList);
    const clean = isUnscorable(scored) ? null : scored;
    return {
      entry,
      clean,
      card,
      verdict: supplementVerdict(card, clean?.yourScore ?? null, rules.safety),
      personal: !!clean && isPersonal(clean),
    };
  }, [entry, rules, avoidList]);
}
