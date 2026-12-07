/**
 * App-wide state: the scoring rules in use, the avoid list and recent lookups. All of it
 * loads from the phone before the first screen shows, and the rules refresh from the API
 * once per launch.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import type { AvoidList } from '../core/clean';
import { EMPTY_AVOID_LIST } from '../core/clean';
import type { CleanRule, Rules } from '../core/rules';
import type { LabelDraft } from '../core/labelDraft';
import type { SupplementLabel } from '../core/supplement';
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
import { BUNDLED_RULES, loadRules, refreshRules, type ActiveRules } from './rulesStore';
import { deleteEverything } from './deleteData';
import { deletePhotos } from '../features/label/photos';
import { deleteScanLogFile, scanLog } from './scanLogStore';

type AppState = {
  ready: boolean;
  rules: Rules;
  avoidList: AvoidList;
  /** Turns an avoid-list rule on or off for this user's own Clean score. */
  setAvoid: (rule: CleanRule, on: boolean) => void;
  /** True when the rule counts in this user's own score. */
  isAvoiding: (rule: CleanRule) => boolean;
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

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [active, setActive] = useState<ActiveRules>({ rules: BUNDLED_RULES, etag: null, from: 'bundled' });
  const [avoidList, setAvoidList] = useState<AvoidList>(EMPTY_AVOID_LIST);
  const [recent, setRecent] = useState<RecentLookup[]>([]);
  const [mode, setMode] = useState<ScanMode>('food');
  const [supplements, setSupplements] = useState<Record<string, SupplementEntry>>({});
  const [pendingLabel, setPendingLabel] = useState<PendingLabel | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const [rules, avoid, saved] = await Promise.all([loadRules(), loadAvoidList(), loadRecent()]);
      if (cancelled) return;
      setActive(rules);
      setAvoidList(avoid);
      setRecent(saved);
      setReady(true);
      const fresh = await refreshRules(rules);
      if (fresh && !cancelled) setActive(fresh);
      const log = await scanLog();
      await log?.rulesSeen((fresh ?? rules).rules.version);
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

  const rememberSupplement = useCallback((entry: SupplementEntry) => {
    setSupplements((all) => ({ ...all, [entry.key]: entry }));
  }, []);
  const findSupplement = useCallback((key: string) => supplements[key] ?? null, [supplements]);

  const value = useMemo<AppState>(
    () => ({
      ready,
      rules: active.rules,
      avoidList,
      setAvoid,
      isAvoiding,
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
    }),
    [
      ready,
      active.rules,
      avoidList,
      setAvoid,
      isAvoiding,
      recent,
      remember,
      findRecent,
      mode,
      rememberSupplement,
      findSupplement,
      pendingLabel,
      deleteAll,
    ],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useAppState(): AppState {
  const value = useContext(Context);
  if (!value) throw new Error('useAppState needs AppStateProvider');
  return value;
}
