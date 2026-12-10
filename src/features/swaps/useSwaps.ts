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
import { labelKey, supplementTitle, type SupplementLabel } from '../../core/supplement';
import { fetchCandidates } from '../../data/api';
import { makeCandidateCache } from './candidateCache';
import { useAppState } from '../../data/AppState';
import { storeCandidates } from '../../data/storeWorld';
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

function useSubject(kind: SwapSubject, key: string | undefined): Product | SupplementLabel | null {
  const { findRecent, findSupplement } = useAppState();
  if (!key) return null;
  if (kind === 'food') return findRecent(key)?.product ?? null;
  return findSupplement(key)?.label ?? null;
}

export function useSwaps(kind: SwapSubject, key: string | undefined): SwapsView | null {
  const { catalog, rules, avoidList, storeDay } = useAppState();
  const subject = useSubject(kind, key);
  const [attempt, setAttempt] = useState(0);
  const [response, setResponse] = useState<{ path: string; body: CandidatesResponse | null } | null>(null);

  const priced = useMemo(() => {
    if (!subject) return null;
    const today = new Date();
    if (kind === 'food') {
      const product = subject as Product;
      const swaps = findFoodSwaps(product, catalog, rules, today, avoidList);
      return swaps ? { swaps, yourName: productTitle(product), fromCode: product.code } : null;
    }
    const label = subject as SupplementLabel;
    const swaps = findPreworkoutSwaps(label, catalog, rules, today, avoidList);
    return swaps ? { swaps, yourName: supplementTitle(label), fromCode: labelKey(label) } : null;
  }, [kind, subject, catalog, rules, avoidList]);

  const path = priced ? candidatesPath(priced.swaps) : null;
  // Development builds only: the store seed's made-up label database answers instead of the API.
  const storeBody = useMemo(() => (__DEV__ && storeDay && path ? storeCandidates(path, rules, storeDay) : null), [storeDay, path, rules]);
  useEffect(() => {
    if (!path || storeBody) return;
    let live = true;
    void cache.get(path).then((body) => {
      if (live) setResponse({ path, body });
    });
    return () => {
      live = false;
    };
  }, [path, attempt, storeBody]);

  const retry = useCallback(() => {
    setResponse(null);
    setAttempt((n) => n + 1);
  }, []);

  const noPrice = useMemo<NoPriceState>(() => {
    if (!priced || !path) return { status: 'loading' };
    const body = storeBody ?? (response?.path === path ? response.body : cache.arrived(path));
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
  }, [priced, response, path, storeBody, catalog, rules, avoidList]);

  if (!priced) return null;
  return { ...priced, noPrice, retry };
}
