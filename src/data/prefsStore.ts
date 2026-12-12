/**
 * The avoid list and recent lookups, kept on this phone only.
 */
import type { SourceInfo } from '../core/api';
import { EMPTY_AVOID_LIST, type AvoidList } from '../core/clean';
import type { Product } from '../core/product';
import { KEYS, readJson, remove, writeJson } from './storage';

export type RecentLookup = { product: Product; source: SourceInfo; at: number };

/** Enough to reopen the last few results without the network. */
export const MAX_RECENT = 20;

export async function loadAvoidList(): Promise<AvoidList> {
  const saved = await readJson<Partial<AvoidList>>(KEYS.avoidList);
  const ids = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  return saved ? { picked: ids(saved.picked), switchedOff: ids(saved.switchedOff) } : EMPTY_AVOID_LIST;
}

export async function saveAvoidList(list: AvoidList): Promise<void> {
  await writeJson(KEYS.avoidList, list);
}

export async function loadRecent(): Promise<RecentLookup[]> {
  const saved = await readJson<RecentLookup[]>(KEYS.recent);
  return Array.isArray(saved) ? saved.filter((r) => r && r.product && r.source) : [];
}

export function addRecent(list: RecentLookup[], entry: RecentLookup): RecentLookup[] {
  return [entry, ...list.filter((r) => r.product.code !== entry.product.code)].slice(0, MAX_RECENT);
}

export async function saveRecent(list: RecentLookup[]): Promise<void> {
  await writeJson(KEYS.recent, list);
}

/** "Delete my data": the avoid list, its settings and recent lookups. */
export async function deleteMyData(): Promise<void> {
  await remove(KEYS.avoidList, KEYS.recent, KEYS.buy);
}

/** Turns one avoid-list rule on or off: opt-in rules are picked, switchable rules switched off. */
export function setAvoid(list: AvoidList, ruleId: string, applies: 'opt-in' | 'switchable', on: boolean): AvoidList {
  const without = (ids: string[]) => ids.filter((id) => id !== ruleId);
  if (applies === 'opt-in') return { ...list, picked: on ? [...without(list.picked), ruleId] : without(list.picked) };
  // A switchable rule is "on" while it counts, so switching it off adds it to switchedOff.
  return { ...list, switchedOff: on ? without(list.switchedOff) : [...without(list.switchedOff), ruleId] };
}
