/**
 * One product's scores, under the rules in use and this user's avoid list. Scores are worked
 * out on the phone every time, never stored, so a rules change shows on the next launch.
 */
import { useMemo } from 'react';

import type { SourceInfo } from '../../core/api';
import { computeClean, type CleanResult } from '../../core/clean';
import { computeGains, isUnscorable, type GainsResult } from '../../core/gains';
import type { Product } from '../../core/product';
import { useAppState } from '../../data/AppState';

export type ScoredProduct = { product: Product; source: SourceInfo; gains: GainsResult; clean: CleanResult };

/** The product last looked up under this barcode, scored; null when it is unknown or cannot be scored. */
export function useScoredProduct(code: string | undefined): ScoredProduct | null {
  const { findRecent, rules, avoidList } = useAppState();
  const entry = code ? findRecent(code) : null;
  return useMemo(() => {
    if (!entry) return null;
    const gains = computeGains(entry.product, rules.gains);
    const clean = computeClean(entry.product, rules.clean, avoidList);
    if (isUnscorable(gains) || isUnscorable(clean)) return null;
    return { product: entry.product, source: entry.source, gains, clean };
  }, [entry, rules, avoidList]);
}
