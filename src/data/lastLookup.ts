/**
 * Hands the latest lookup from the scanner to the screen that shows it.
 * Holds one outcome in memory, replaced by the next scan: no stored copy of product data.
 */
import type { NormalizedBarcode } from '../core/barcode';
import type { LookupOutcome } from './offClient';

export type LastLookup = { barcode: NormalizedBarcode; outcome: LookupOutcome };

let last: LastLookup | null = null;

export function setLastLookup(value: LastLookup): void {
  last = value;
}

export function getLastLookup(code: string): LastLookup | null {
  return last && last.barcode.code === code ? last : null;
}
