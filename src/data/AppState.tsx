/**
 * App-wide state: the scoring rules and swap catalog in use, the avoid list and recent
 * lookups. All of it loads from the phone before the first screen shows, and the rules and
 * the catalog refresh from the API once per launch. In a development build, the store seed
 * (src/data/storeWorld.ts) swaps in its made-up catalog until another seed is written.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import type { AvoidList } from '../core/clean';
import { EMPTY_AVOID_LIST } from '../core/clean';
import type { Catalog } from '../core/catalog';
import type { CleanRule, Rules } from '../core/rules';
import type { LabelDraft } from '../core/labelDraft';
import type { SupplementLabel } from '../core/supplement';
import { localDay, offsetAt, type Day } from '../core/weeks';
import type { SupplementSource } from './api';
import {
  addRecent,
  deleteMyData,
  loadAvoidList,
  loadRecent,
  saveAvoidList,
  saveRecent,
  setAvoid as setAvoidIn,
  type RecentLookup,
} from './prefsStore';
import { BUNDLED_CATALOG, loadCatalog, refreshCatalog, type ActiveCatalog } from './catalogStore';
import { KEYS, readJson, writeJson } from './storage';
import { storeCatalog } from './storeWorld';
import { BUNDLED_RULES, loadRules, refreshRules, type ActiveRules } from './rulesStore';
import { deleteEverything } from './deleteData';
import { deletePhotos } from '../features/label/photos';
import { deleteScanLogFile, scanLog } from './scanLogStore';
import { refreshSavedProducts } from './refreshSaved';

type AppState = {
  ready: boolean;
  rules: Rules;
  /** The swap catalog: products a swap can be, with their labels and dated prices. */
  catalog: Catalog;
  avoidList: AvoidList;
  /** Turns an avoid-list rule on or off for this user's own Clean score. */
  setAvoid: (rule: CleanRule, on: boolean) => void;
  /** True when the rule counts in this user's own score. */
  isAvoiding: (rule: CleanRule) => boolean;
  /** Sets the whole avoid list, from a backup (src/data/account/). */
  replaceAvoidList: (list: AvoidList) => void;
  recent: RecentLookup[];
  remember: (entry: RecentLookup) => void;
  findRecent: (code: string) => RecentLookup | null;
  /** What the scanner looks up: foods (Gains and Clean) or supplements (Clean and safety checks). */
  mode: ScanMode;
  setMode: (mode: ScanMode) => void;
  /** Supplement labels looked up or read from photos this session, by barcode or PHOTO_KEY. */
  rememberSupplement: (entry: SupplementEntry) => void;
  findSupplement: (key: string) => SupplementEntry | null;
  /** A label read from photos, waiting for the person to check it. */
  pendingLabel: PendingLabel | null;
  setPendingLabel: (label: PendingLabel | null) => void;
  deleteAll: () => Promise<void>;
  /** Development builds only: turns the store seed's made-up catalog on or off. */
  /** Development builds only: the day the store seed's made-up world was opened, or null when it is not open. */
  storeDay: Day | null;
  setStoreWorld: (on: boolean) => void;
};

/** Photo URIs are files on this phone, deleted once the label is checked or abandoned. */
export type PendingLabel = { code: string | null; photos: { panel: string; ingredients: string }; draft: LabelDraft };

export type ScanMode = 'food' | 'supplement';

/** A label read from photos without a barcode is kept under this key until the next one. */
export const PHOTO_KEY = 'photo';

export type SupplementEntry = {
  key: string;
  label: SupplementLabel;
  source: SupplementSource;
  at: number;
  /** Read from this person's own photos just now. */
  own?: boolean;
};

const Context = createContext<AppState | null>(null);

function today(): Day {
  const now = Date.now();
  return localDay(now, offsetAt(now));
}

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [active, setActive] = useState<ActiveRules>({ rules: BUNDLED_RULES, etag: null, from: 'bundled' });
  const [activeCatalog, setActiveCatalog] = useState<ActiveCatalog>({ catalog: BUNDLED_CATALOG, etag: null, from: 'bundled' });
  const [avoidList, setAvoidList] = useState<AvoidList>(EMPTY_AVOID_LIST);
  const [recent, setRecent] = useState<RecentLookup[]>([]);
  const [mode, setMode] = useState<ScanMode>('food');
  const [supplements, setSupplements] = useState<Record<string, SupplementEntry>>({});
  const [pendingLabel, setPendingLabel] = useState<PendingLabel | null>(null);
  // Development builds only: the day the store seed's catalog was switched on, its prices dated from it.
  const [storeDay, setStoreDay] = useState<Day | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const [rules, catalog, avoid, saved, store] = await Promise.all([
        loadRules(),
        loadCatalog(),
        loadAvoidList(),
        loadRecent(),
        __DEV__ ? readJson<boolean>(KEYS.devStoreWorld) : null,
      ]);
      if (cancelled) return;
      setActive(rules);
      setActiveCatalog(catalog);
      setStoreDay(store === true ? today() : null);
      setAvoidList(avoid);
      setRecent(saved);
      setReady(true);
      const [fresh, freshCatalog] = await Promise.all([refreshRules(rules), refreshCatalog(catalog)]);
      if (fresh && !cancelled) setActive(fresh);
      if (freshCatalog && !cancelled) setActiveCatalog(freshCatalog);
      const log = await scanLog();
      await log?.rulesSeen((fresh ?? rules).rules.version);
      // Foods saved before rules 1.3 get their per-100 g values; recent lookups take the new copy.
      if (log && !cancelled) {
        await refreshSavedProducts(log, (fresh ?? rules).rules, ({ product, source }) => {
          if (cancelled) return;
          setRecent((list) => {
            if (!list.some((r) => r.product.code === product.code)) return list;
            const next = list.map((r) => (r.product.code === product.code ? { ...r, product, source } : r));
            void saveRecent(next);
            return next;
          });
        }).catch((e: unknown) => console.warn('saved products not refreshed', e));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const setAvoid = useCallback((rule: CleanRule, on: boolean) => {
    if (rule.applies === 'always') return;
    setAvoidList((list) => {
      const next = setAvoidIn(list, rule.id, rule.applies as 'opt-in' | 'switchable', on);
      void saveAvoidList(next);
      return next;
    });
  }, []);

  const replaceAvoidList = useCallback((list: AvoidList) => {
    setAvoidList(list);
    void saveAvoidList(list);
  }, []);

  const isAvoiding = useCallback(
    (rule: CleanRule) =>
      rule.applies === 'always' ||
      (rule.applies === 'switchable' ? !avoidList.switchedOff.includes(rule.id) : avoidList.picked.includes(rule.id)),
    [avoidList],
  );

  const remember = useCallback((entry: RecentLookup) => {
    setRecent((list) => {
      const next = addRecent(list, entry);
      void saveRecent(next);
      return next;
    });
  }, []);

  const findRecent = useCallback((code: string) => recent.find((r) => r.product.code === code) ?? null, [recent]);

  const deleteAll = useCallback(async () => {
    await deleteEverything({
      scanLog,
      deleteScanLogFile,
      deletePrefs: deleteMyData,
      deletePhotos,
      photos: [pendingLabel?.photos.panel, pendingLabel?.photos.ingredients],
    });
    setAvoidList(EMPTY_AVOID_LIST);
    setRecent([]);
    setSupplements({});
    setPendingLabel(null);
  }, [pendingLabel]);

  const setStoreWorld = useCallback((on: boolean) => {
    if (!__DEV__) return;
    setStoreDay(on ? today() : null);
    void writeJson(KEYS.devStoreWorld, on);
  }, []);
  const catalog = useMemo(
    () => (__DEV__ && storeDay ? storeCatalog(activeCatalog.catalog, storeDay) : activeCatalog.catalog),
    [storeDay, activeCatalog.catalog],
  );

  const rememberSupplement = useCallback((entry: SupplementEntry) => {
    setSupplements((all) => ({ ...all, [entry.key]: entry }));
  }, []);
  const findSupplement = useCallback((key: string) => supplements[key] ?? null, [supplements]);

  const value = useMemo<AppState>(
    () => ({
      ready,
      rules: active.rules,
      catalog,
      avoidList,
      setAvoid,
      isAvoiding,
      replaceAvoidList,
      recent,
      remember,
      findRecent,
      mode,
      setMode,
      rememberSupplement,
      findSupplement,
      pendingLabel,
      setPendingLabel,
      deleteAll,
      storeDay,
      setStoreWorld,
    }),
    [
      ready,
      active.rules,
      catalog,
      avoidList,
      setAvoid,
      isAvoiding,
      replaceAvoidList,
      recent,
      remember,
      findRecent,
      mode,
      rememberSupplement,
      findSupplement,
      pendingLabel,
      deleteAll,
      storeDay,
      setStoreWorld,
    ],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useAppState(): AppState {
  const value = useContext(Context);
  if (!value) throw new Error('useAppState needs AppStateProvider');
  return value;
}
