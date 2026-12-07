/**
 * Product lookup by barcode. Public-domain sources come first, Open Food Facts last:
 * 1. USDA FoodData Central Branded Foods, the base for packaged foods.
 * 2. NIH DSLD, for products sold as supplements.
 * 3. Open Food Facts, only when neither has a product it can score, and within its shared
 *    budget of 15 reads a minute.
 * Each answer uses exactly one source, says which, and carries that source's attribution.
 *
 * Open Food Facts is asked only when USDA and DSLD both answered that they lack the product,
 * never because one did not answer. When USDA does not answer, DSLD is still asked and may answer
 * with a product; otherwise, and when DSLD does not answer, the lookup says it failed, so a
 * barcode's source, and its scores, never depend on an upstream's load.
 */
import type { LookupResponse, SourceInfo } from '../../src/core/api';
import { computeClean } from '../../src/core/clean';
import { dsldLabelPageUrl } from '../../src/core/dsld';
import { computeGains, isUnscorable } from '../../src/core/gains';
import { OFF_ATTRIBUTION, OFF_LICENSE_URL, offProductPageUrl } from '../../src/core/openFoodFacts';
import type { DataSource, Product } from '../../src/core/product';
import type { Rules } from '../../src/core/rules';
import { fdcFoodPageUrl } from '../../src/core/usda';
import type { Deps } from './env';
import { fromDsld, fromOff, fromUsda } from './sources';

function sourceInfo(source: DataSource, code: string, id: number | null, fetchedAt: number): SourceInfo {
  const at = new Date(fetchedAt).toISOString();
  switch (source) {
    case 'usda':
      return {
        id: 'usda',
        name: 'USDA FoodData Central',
        url: fdcFoodPageUrl(id ?? 0),
        license: 'Public domain (CC0 1.0)',
        licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
        attribution: null,
        fetchedAt: at,
      };
    case 'dsld':
      return {
        id: 'dsld',
        name: 'NIH Dietary Supplement Label Database',
        url: dsldLabelPageUrl(id ?? 0),
        license: 'Public domain (CC0 1.0)',
        licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/',
        attribution: null,
        fetchedAt: at,
      };
    case 'off':
      return {
        id: 'off',
        name: 'Open Food Facts',
        url: offProductPageUrl(code),
        license: 'Open Database License (ODbL)',
        licenseUrl: OFF_LICENSE_URL,
        attribution: OFF_ATTRIBUTION,
        fetchedAt: at,
      };
  }
}

function found(product: Product, source: SourceInfo, rules: Rules): LookupResponse {
  const gains = computeGains(product, rules.gains);
  const clean = computeClean(product, rules.clean);
  return {
    status: 'found',
    product,
    source,
    scores: {
      rulesVersion: rules.version,
      gains: isUnscorable(gains) ? null : gains.score,
      clean: isUnscorable(clean) ? null : clean.score,
    },
  };
}

type Incomplete = { name: string | null; brand: string | null; source: SourceInfo };

export async function lookup(deps: Deps, code: string, rules: Rules): Promise<LookupResponse> {
  let incomplete: Incomplete | null = null;

  const usda = await fromUsda(deps, code);
  if (usda.kind === 'hit') {
    const info = sourceInfo('usda', code, usda.id, usda.fetchedAt);
    if (usda.outcome.kind === 'product') return found(usda.outcome.product, info, rules);
    incomplete = { name: usda.outcome.name, brand: usda.outcome.brand, source: info };
  }

  const dsld = await fromDsld(deps, code);
  if (dsld.kind === 'error') return { status: 'upstream-error' };
  if (dsld.kind === 'hit') {
    const info = sourceInfo('dsld', code, dsld.id, dsld.fetchedAt);
    if (dsld.outcome.kind === 'product') return found(dsld.outcome.product, info, rules);
    incomplete ??= { name: dsld.outcome.name, brand: dsld.outcome.brand, source: info };
  }
  if (usda.kind === 'error') return { status: 'upstream-error' };

  const off = await fromOff(deps, code);
  if (off.kind === 'hit') {
    const info = sourceInfo('off', code, null, off.fetchedAt);
    if (off.outcome.kind === 'product') return found(off.outcome.product, info, rules);
    if (off.outcome.kind === 'incomplete') incomplete ??= { name: off.outcome.name, brand: off.outcome.brand, source: info };
  }

  if (incomplete) return { status: 'incomplete', code, ...incomplete };
  if (off.kind === 'busy') return { status: 'busy', retryAfter: off.retryAfterSeconds };
  // Open Food Facts did not answer and might have had it: say so rather than "not found".
  if (off.kind === 'error') return { status: 'upstream-error' };
  return { status: 'not-found', code };
}
