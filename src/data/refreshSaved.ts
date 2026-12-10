/**
 * Foods saved before rules 1.3 have no per-100 g values, and an everyday food among them can no
 * longer be scored: it would drop out of the stack's Clean score and its result would not open.
 * Such a food is looked up again and its new copy stored, without logging a scan. At launch a
 * few at a time are refreshed, newest first; opening one refreshes it on the spot.
 */
import { computeClean } from '../core/clean';
import { isUnscorable } from '../core/gains';
import type { Product } from '../core/product';
import type { Rules } from '../core/rules';
import { lookupProduct, type LookupOutcome } from './api';
import type { ProductRow, ScanLog } from './scanLog';

/** At most this many lookups a launch, to stay gentle on the API's quotas. */
export const REFRESH_LIMIT = 20;

/** True for a stored food from before rules 1.3 that cannot be scored without per-100 g values. */
export function needsRefresh(row: Pick<ProductRow, 'mode' | 'data'>, rules: Rules): boolean {
  if (row.mode !== 'food' || row.data === null || typeof row.data !== 'object') return false;
  const product = row.data as Product;
  if (product.per100g !== undefined) return false;
  try {
    const clean = computeClean(product, rules.clean);
    return isUnscorable(clean) && clean.unscorable === 'missing-data';
  } catch {
    // A label this engine cannot read at all is left alone.
    return false;
  }
}

type Log = Pick<ScanLog, 'history' | 'updateProduct'>;
type Lookup = (code: string) => Promise<LookupOutcome>;
type Found = Extract<LookupOutcome, { kind: 'found' }>;

/**
 * Looks one stored food up again and stores the new copy. Resolves it, 'stop' when the API is
 * unreachable or not yet on rules 1.3 (so later lookups would fail too), or null otherwise.
 */
export async function refreshOne(log: Log, code: string, lookup: Lookup = lookupProduct): Promise<Found | 'stop' | null> {
  const outcome = await lookup(code);
  if (outcome.kind === 'error') return 'stop';
  if (outcome.kind !== 'found') return null;
  if (outcome.product.per100g === undefined) return 'stop';
  const { product, source } = outcome;
  const stored = await log.updateProduct({ code, mode: 'food', name: product.name, brand: product.brand, source: source.id, data: product, sourceInfo: source });
  return stored ? outcome : null;
}

/** Refreshes up to REFRESH_LIMIT stored foods that need it, newest first; calls `onRefreshed` for each. */
export async function refreshSavedProducts(
  log: Log,
  rules: Rules,
  onRefreshed: (found: Found) => void = () => {},
  lookup: Lookup = lookupProduct,
): Promise<number> {
  const { products } = await log.history();
  const stale = products
    .filter((p) => needsRefresh(p, rules))
    .sort((a, b) => b.savedAt - a.savedAt)
    .slice(0, REFRESH_LIMIT);
  let refreshed = 0;
  for (const row of stale) {
    const got = await refreshOne(log, row.code, lookup);
    if (got === 'stop') break;
    if (got === null) continue;
    onRefreshed(got);
    refreshed++;
  }
  return refreshed;
}
