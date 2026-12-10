/**
 * Opens a product the scan log kept on its result screen, as if it had just been looked up:
 * the result screens read the product from memory, so it is put back there first. Nothing is
 * logged, so opening a product from the stack or Scan history never counts as a scan. A food
 * saved before rules 1.3 that cannot be scored without per-100 g values is looked up again
 * first (refreshSaved.ts).
 */
import { useCallback } from 'react';

import type { SourceInfo } from '../../core/api';
import { dsldLabelPageUrl } from '../../core/dsld';
import { OFF_ATTRIBUTION, OFF_LICENSE_URL, offProductPageUrl } from '../../core/openFoodFacts';
import type { Product } from '../../core/product';
import type { SupplementLabel } from '../../core/supplement';
import type { SupplementSource } from '../../data/api';
import { PHOTO_KEY, useAppState } from '../../data/AppState';
import type { LoggedProduct } from '../../data/logView';
import { needsRefresh, refreshOne } from '../../data/refreshSaved';
import type { ProductRow } from '../../data/scanLog';
import { scanLog } from '../../data/scanLogStore';
import { nav } from '../../ui/nav';

const PUBLIC_DOMAIN = { license: 'Public domain (CC0 1.0)', licenseUrl: 'https://creativecommons.org/publicdomain/zero/1.0/' };

/** The data source of a food stored before milestone 5, which kept only the source's id. */
export function storedFoodSource(row: ProductRow): SourceInfo {
  if (row.sourceInfo) return row.sourceInfo as SourceInfo;
  const fetchedAt = new Date(row.savedAt).toISOString();
  if (row.source === 'off') {
    return { id: 'off', name: 'Open Food Facts', url: offProductPageUrl(row.code), license: 'Open Database License (ODbL)', licenseUrl: OFF_LICENSE_URL, attribution: OFF_ATTRIBUTION, fetchedAt };
  }
  if (row.source === 'dsld') {
    return { id: 'dsld', name: 'NIH Dietary Supplement Label Database', url: 'https://dsld.od.nih.gov/', ...PUBLIC_DOMAIN, attribution: null, fetchedAt };
  }
  return { id: 'usda', name: 'USDA FoodData Central', url: 'https://fdc.nal.usda.gov/', ...PUBLIC_DOMAIN, attribution: null, fetchedAt };
}

/** The same for a supplement label. */
export function storedSupplementSource(row: ProductRow): SupplementSource {
  if (row.sourceInfo) return row.sourceInfo as SupplementSource;
  const fetchedAt = new Date(row.savedAt).toISOString();
  const label = row.data as SupplementLabel;
  if (label.source?.kind === 'dsld') {
    return { id: 'dsld', name: 'NIH Dietary Supplement Label Database', url: dsldLabelPageUrl(label.source.id), license: PUBLIC_DOMAIN.license, fetchedAt };
  }
  return { id: 'label-photo', name: 'Your label photos', url: null, license: 'Facts from the label', fetchedAt };
}

/** Puts a logged product back in memory, as the result and swaps screens read it; resolves its key. */
function useRestore(): (product: LoggedProduct) => Promise<string> {
  const { remember, rememberSupplement, rules } = useAppState();
  return useCallback(
    async (p: LoggedProduct) => {
      if (p.mode === 'food') {
        let product = p.row.data as Product;
        let source = storedFoodSource(p.row);
        if (needsRefresh(p.row, rules)) {
          const log = await scanLog();
          const got = log ? await refreshOne(log, p.code).catch(() => null) : null;
          if (got && got !== 'stop') ({ product, source } = got);
        }
        remember({ product, source, at: Date.now() });
        return p.code;
      }
      const key = p.code || PHOTO_KEY;
      rememberSupplement({ key, label: p.row.data as SupplementLabel, source: storedSupplementSource(p.row), at: Date.now(), own: p.row.source === 'label-photo' });
      return key;
    },
    [remember, rememberSupplement, rules],
  );
}

/** Opens a logged product's result screen. */
export function useOpenProduct(): (product: LoggedProduct) => void {
  const restore = useRestore();
  return useCallback(
    (p: LoggedProduct) => {
      void restore(p).then((key) => {
        if (p.mode === 'food') nav.push({ pathname: '/result/[code]', params: { code: key } });
        else nav.push({ pathname: '/supplement/[key]', params: { key } });
      });
    },
    [restore],
  );
}

/** Opens the swaps for a logged product, as its result screen's "Find a swap" does. */
export function useOpenSwaps(): (product: LoggedProduct) => void {
  const restore = useRestore();
  return useCallback(
    (p: LoggedProduct) => {
      void restore(p).then((key) => nav.push({ pathname: '/swaps/[key]', params: { key, kind: p.mode } }));
    },
    [restore],
  );
}
