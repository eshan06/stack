/**
 * App-wide state: the scoring rules in use, the avoid list and recent lookups. All of it
 * loads from the phone before the first screen shows, and the rules refresh from the API
 * once per launch.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import type { AvoidList } from '../core/clean';
import { EMPTY_AVOID_LIST } from '../core/clean';
import type { CleanRule, Rules } from '../core/rules';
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
import { scanLog } from './scanLogStore';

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
  deleteAll: () => Promise<void>;
};

const Context = createContext<AppState | null>(null);

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [active, setActive] = useState<ActiveRules>({ rules: BUNDLED_RULES, etag: null, from: 'bundled' });
  const [avoidList, setAvoidList] = useState<AvoidList>(EMPTY_AVOID_LIST);
  const [recent, setRecent] = useState<RecentLookup[]>([]);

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
    await deleteMyData();
    await (await scanLog())?.deleteAll();
    setAvoidList(EMPTY_AVOID_LIST);
    setRecent([]);
  }, []);

  const value = useMemo<AppState>(
    () => ({ ready, rules: active.rules, avoidList, setAvoid, isAvoiding, recent, remember, findRecent, deleteAll }),
    [ready, active.rules, avoidList, setAvoid, isAvoiding, recent, remember, findRecent, deleteAll],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useAppState(): AppState {
  const value = useContext(Context);
  if (!value) throw new Error('useAppState needs AppStateProvider');
  return value;
}
