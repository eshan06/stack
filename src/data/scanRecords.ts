/**
 * What one result writes to the scan log: one scan row with the scores and the rules version
 * that made them, and the product or label as it was shown. Built here, apart from the
 * screens, so tests can pin it.
 */
import type { SourceInfo } from '../core/api';
import type { AvoidList } from '../core/clean';
import { computeClean } from '../core/clean';
import { computeGains, isUnscorable } from '../core/gains';
import type { Product } from '../core/product';
import type { Rules } from '../core/rules';
import type { SafetyCard } from '../core/safety';
import { cleanInputFromSupplement, labelKey, supplementTitle, type SupplementLabel } from '../core/supplement';
import type { SupplementSource } from './api';
import type { ProductEntry, ScanEntry, ScanLog } from './scanLog';

export type ScanRecord = { scan: ScanEntry; product: ProductEntry };

export function foodRecord(product: Product, source: SourceInfo, rules: Rules, avoid: AvoidList): ScanRecord {
  const gains = computeGains(product, rules.gains);
  const clean = computeClean(product, rules.clean, avoid);
  return {
    scan: {
      code: product.code,
      mode: 'food',
      source: source.id,
      clean: isUnscorable(clean) ? null : clean.yourScore,
      gains: isUnscorable(gains) ? null : gains.score,
      safety: null,
      rulesVersion: rules.version,
    },
    product: { code: product.code, mode: 'food', name: product.name, brand: product.brand, source: source.id, data: product, sourceInfo: source },
  };
}

/** A supplement from DSLD, a shared label, or this person's own checked photos. */
export function supplementRecord(label: SupplementLabel, source: SupplementSource, card: SafetyCard, rules: Rules, avoid: AvoidList): ScanRecord {
  const clean = computeClean(cleanInputFromSupplement(label), rules.clean, avoid);
  const code = labelKey(label) ?? '';
  return {
    scan: {
      code,
      mode: 'supplement',
      source: source.id,
      clean: isUnscorable(clean) ? null : clean.yourScore,
      gains: null,
      safety: { passed: card.passed, total: card.total },
      rulesVersion: rules.version,
    },
    product: { code, mode: 'supplement', name: supplementTitle(label), brand: label.brand, source: source.id, data: label, sourceInfo: source },
  };
}

/** Writes the record; the app works without the log, so a failure is only logged. */
export async function recordScan(log: ScanLog | null, record: ScanRecord): Promise<void> {
  try {
    await log?.logScan(record.scan, record.product);
  } catch (e) {
    console.warn('scan log write failed', e);
  }
}
