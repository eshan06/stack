/**
 * Swaps for one scanned product: the priced picks from the catalog, scored here, and the
 * no-price picks from the label databases, which the API sends pre-scored and this phone scores
 * again with your avoid list. Nothing here is stored.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';

import {
  candidatesPath,
  databaseCounts,
  findNoPriceSwaps,
  type CandidatesResponse,
  type NoPricePick,
} from '../../core/candidates';
import type { Product } from '../../core/product';
import { findFoodSwaps, findPreworkoutSwaps, type Swaps } from '../../core/swaps';
import { supplementTitle, type SupplementLabel } from '../../core/supplement';
import { fetchCandidates } from '../../data/api';
import { makeCandidateCache } from './candidateCache';
import { useAppState } from '../../data/AppState';
import { productTitle } from '../../ui/copy';

export type SwapSubject = 'food' | 'supplement';

export type NoPriceState =
  | { status: 'loading' }
  | { status: 'failed' }
  | {
      status: 'ready';
      /** Best first, at most 50, none of them in the catalog. */
      picks: NoPricePick[];
      /** Catalog and database together, for "No better swap yet". */
      counts: { checked: number; passClean: number; passSecond: number };
    };

export type SwapsView = {
  swaps: Swaps;
  /** Your product's name as the swap screens show it. */
  yourName: string;
  /** Your product's barcode, for the swap-made event; null for a label read from photos without one. */
  fromCode: string | null;
  noPrice: NoPriceState;
  retry: () => void;
};

const cache = makeCandidateCache((path) => fetchCandidates(path));

function useSubject(kind: SwapSubject, key: string | undefined): { product: Product } | { label: SupplementLabel } | null {
  const { findRecent, findSupplement } = useAppState();
  if (!key) return null;
  if (kind === 'food') {
    const recent = findRecent(key);
    return recent ? { product: recent.product } : null;
  }
  const entry = findSupplement(key);
  return entry ? { label: entry.label } : null;
}

export function useSwaps(kind: SwapSubject, key: string | undefined): SwapsView | null {
  const { catalog, rules, avoidList } = useAppState();
  const subject = useSubject(kind, key);
  const [attempt, setAttempt] = useState(0);
  const [response, setResponse] = useState<{ path: string; body: CandidatesResponse | null } | null>(null);

  const priced = useMemo(() => {
    if (!subject) return null;
    const today = new Date();
    if ('product' in subject) {
      const swaps = findFoodSwaps(subject.product, catalog, rules, today, avoidList);
      return swaps ? { swaps, yourName: productTitle(subject.product), fromCode: subject.product.code } : null;
    }
    const swaps = findPreworkoutSwaps(subject.label, catalog, rules, today, avoidList);
    return swaps ? { swaps, yourName: supplementTitle(subject.label), fromCode: subject.label.code } : null;
  }, [subject, catalog, rules, avoidList]);

  const path = priced ? candidatesPath(priced.swaps) : null;
  useEffect(() => {
    if (!path) return;
    let live = true;
    void cache.get(path).then((body) => {
      if (live) setResponse({ path, body });
    });
    return () => {
      live = false;
    };
  }, [path, attempt]);

  const retry = useCallback(() => {
    setResponse(null);
    setAttempt((n) => n + 1);
  }, []);

  const noPrice = useMemo<NoPriceState>(() => {
    if (!priced || !path) return { status: 'loading' };
    const body = response?.path === path ? response.body : cache.arrived(path);
    if (body === undefined) return { status: 'loading' };
    if (body === null) return { status: 'failed' };
    const { swaps } = priced;
    const exclude = new Set(catalog.products.map((p) => p.code));
    if (priced.fromCode) exclude.add(priced.fromCode);
    const picks = findNoPriceSwaps(swaps, body.candidates, rules, catalog.rules.minClean, exclude, avoidList);
    const db = databaseCounts(body, swaps.cleanToBeat.above, swaps.cleanToBeat.atLeast);
    return {
      status: 'ready',
      picks,
      counts: { checked: swaps.checked + db.checked, passClean: swaps.passClean + db.passClean, passSecond: swaps.passSecond + db.passSecond },
    };
  }, [priced, response, path, catalog, rules, avoidList]);

  if (!priced) return null;
  return { ...priced, noPrice, retry };
}
