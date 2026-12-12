/**
 * "Did you buy it?" A swap's store button (or a no-price pick's web search) only opens the link:
 * we cannot see purchases, so nothing is recorded then. The pick is kept as the buy to ask about,
 * and when the app comes back to the foreground the "bought" sheet asks once. Yes records the
 * swap made and, when the product swapped away from is in the stack, puts the pick in its place
 * (scanLog.ts confirmSwap); Not yet, or closing the sheet, records nothing.
 *
 * The buy is kept on the phone too, so the question still comes if iOS closed the app while the
 * store was open; one older than a day is dropped without asking.
 */
import { Linking } from 'react-native';

import { candidateProduct, candidateSupplement, isFoodCandidate, type PreworkoutCandidate } from '../../core/candidates';
import { catalogProduct, catalogSupplement } from '../../core/catalog';
import type { Swaps } from '../../core/swaps';
import type { ProductRef, Scores } from '../../core/stack';
import type { ProductEntry } from '../../data/scanLog';
import { KEYS, readJson, remove, writeJson } from '../../data/storage';
import type { ShownPick } from './swapCopy';

/** A buy waiting for its question: what was swapped away from, and the pick whose store opened. */
export type PendingBuy = {
  /** Your product; null for a label read from photos without a barcode. */
  from: ProductRef | null;
  fromName: string;
  /** The pick's label, as the scan log stores a product. */
  pick: ProductEntry;
  pickName: string;
  /** The pick's scores with your avoid list, to say what Yes does to the stack score. */
  pickScores: Scores;
  /** When its store opened. */
  at: number;
};

/** A buy older than this is not asked about. */
export const BUY_MAX_AGE_MS = 24 * 60 * 60 * 1000;

let pending: PendingBuy | null = null;

/** The pick as the scan log stores a product. */
export function pickEntry(pick: ShownPick): ProductEntry {
  if (pick.priced) {
    const entry = pick.priced.entry;
    const data = entry.category === 'preworkout' ? catalogSupplement(entry) : catalogProduct(entry);
    const mode = entry.category === 'preworkout' ? 'supplement' : 'food';
    return { code: entry.code, mode, name: entry.name, brand: entry.brand, source: entry.source.kind, data };
  }
  const c = pick.noPrice!.candidate;
  if (isFoodCandidate(c)) {
    const product = candidateProduct(c);
    return { code: c.code, mode: 'food', name: product.name, brand: product.brand, source: c.source.kind, data: product };
  }
  const label = candidateSupplement(c as PreworkoutCandidate);
  return { code: c.code, mode: 'supplement', name: label.name, brand: label.brand, source: c.source.kind, data: label };
}

/** The buy a store button starts. */
export function buyOf(swaps: Swaps, from: { code: string | null; name: string }, pick: ShownPick, at: number): PendingBuy {
  return {
    from: from.code === null ? null : { code: from.code, mode: swaps.kind === 'food' ? 'food' : 'supplement' },
    fromName: from.name,
    pick: pickEntry(pick),
    pickName: pick.name,
    pickScores: { clean: pick.clean.yourScore, gains: pick.gains?.score ?? null },
    at,
  };
}

/** Keeps the buy to ask about, then opens its store or search in the browser. */
export async function openStore(buy: PendingBuy, url: string): Promise<void> {
  pending = buy;
  await writeJson(KEYS.buy, buy).catch(() => {});
  await Linking.openURL(url);
}

/** The buy waiting for its question, from memory or, after a restart, from the phone; null when none or too old. */
export async function waitingBuy(now: number): Promise<PendingBuy | null> {
  pending ??= await readJson<PendingBuy>(KEYS.buy);
  if (pending && now - pending.at > BUY_MAX_AGE_MS) await takeBuy();
  return pending;
}

/** The buy to ask about, once: it is forgotten as it is taken, whatever the answer. */
export async function takeBuy(): Promise<PendingBuy | null> {
  const buy = pending;
  pending = null;
  await remove(KEYS.buy).catch(() => {});
  return buy;
}

/** The buy the sheet is asking about right now (set by the watcher as it opens the sheet). */
let asking: PendingBuy | null = null;
export function setAsking(buy: PendingBuy | null): void {
  asking = buy;
}
export function askingBuy(): PendingBuy | null {
  return asking;
}
