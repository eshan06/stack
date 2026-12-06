import AsyncStorage from '@react-native-async-storage/async-storage';

import { RULES } from '../../core/__fixtures__/rules';
import {
  addRecent,
  deleteMyData,
  loadAvoidList,
  MAX_RECENT,
  saveAvoidList,
  saveRecent,
  loadRecent,
  setAvoid,
  type RecentLookup,
} from '../prefsStore';
import { BUNDLED_RULES, loadRules, refreshRules } from '../rulesStore';
import { KEYS } from '../storage';

beforeEach(async () => {
  await AsyncStorage.clear();
});

const response = (status: number, body: unknown, etag?: string) =>
  ({
    status,
    ok: status >= 200 && status < 300,
    json: async () => body,
    headers: new Headers(etag ? { etag } : {}),
  }) as Response;

describe('rules', () => {
  it('starts from the rules the app shipped with', async () => {
    await expect(loadRules()).resolves.toEqual({ rules: BUNDLED_RULES, etag: null, from: 'bundled' });
  });

  it('saves newer rules from the API and uses them on the next launch, with no app update', async () => {
    const newer = {
      ...RULES,
      version: '1.0.1',
      changes: [{ version: '1.0.1', date: '2026-12-07', summary: 'Sweeteners count 10.' }, ...RULES.changes],
      clean: { ...RULES.clean, rules: RULES.clean.rules.map((r) => (r.id === 'C7' ? { ...r, points: 10 } : r)) },
    };
    const fetched = await refreshRules(await loadRules(), {
      fetchImpl: jest.fn().mockResolvedValue(response(200, newer, '"rules-1.0.1"')),
    });
    expect(fetched?.rules.version).toBe('1.0.1');
    const next = await loadRules();
    expect(next).toMatchObject({ etag: '"rules-1.0.1"', from: 'saved' });
    expect(next.rules.clean.rules.find((r) => r.id === 'C7')).toMatchObject({ points: 10 });
  });

  it('does not downgrade to rules older than the shipped ones', async () => {
    const older = { ...RULES, version: '0.9.0' };
    const fetched = await refreshRules(await loadRules(), {
      fetchImpl: jest.fn().mockResolvedValue(response(200, older, '"rules-old"')),
    });
    expect(fetched).toBeNull();
    expect(await AsyncStorage.getItem(KEYS.rules)).toBeNull();
  });

  it('keeps the current rules when the API is down or sends a bad copy', async () => {
    const current = await loadRules();
    expect(await refreshRules(current, { fetchImpl: jest.fn().mockRejectedValue(new TypeError('x')) })).toBeNull();
    expect(
      await refreshRules(current, { fetchImpl: jest.fn().mockResolvedValue(response(200, { schema: 1 })) }),
    ).toBeNull();
    await expect(loadRules()).resolves.toMatchObject({ from: 'bundled' });
  });

  it('ignores a saved copy that is damaged or older than the shipped one', async () => {
    await AsyncStorage.setItem(KEYS.rules, '{not json');
    await expect(loadRules()).resolves.toMatchObject({ from: 'bundled' });
    await AsyncStorage.setItem(KEYS.rules, JSON.stringify({ etag: null, rules: { ...RULES, version: '0.9.0' } }));
    await expect(loadRules()).resolves.toMatchObject({ from: 'bundled' });
  });
});

describe('avoid list', () => {
  it('is empty until the user picks', async () => {
    await expect(loadAvoidList()).resolves.toEqual({ picked: [], switchedOff: [] });
  });

  it('picks opt-in rules and switches off switchable ones', () => {
    let list = setAvoid({ picked: [], switchedOff: [] }, 'C10', 'opt-in', true);
    expect(list).toEqual({ picked: ['C10'], switchedOff: [] });
    list = setAvoid(list, 'C7', 'switchable', false);
    expect(list).toEqual({ picked: ['C10'], switchedOff: ['C7'] });
    list = setAvoid(setAvoid(list, 'C10', 'opt-in', false), 'C7', 'switchable', true);
    expect(list).toEqual({ picked: [], switchedOff: [] });
  });

  it('survives a relaunch, and "Delete my data" removes it and recent lookups, but not the rules', async () => {
    await saveAvoidList({ picked: ['C10'], switchedOff: [] });
    await saveRecent([{ at: 1 } as RecentLookup]);
    await AsyncStorage.setItem(KEYS.rules, JSON.stringify({ etag: null, rules: RULES }));
    await expect(loadAvoidList()).resolves.toEqual({ picked: ['C10'], switchedOff: [] });
    await deleteMyData();
    await expect(loadAvoidList()).resolves.toEqual({ picked: [], switchedOff: [] });
    await expect(loadRecent()).resolves.toEqual([]);
    expect(await AsyncStorage.getItem(KEYS.rules)).not.toBeNull();
  });
});

describe('recent lookups', () => {
  const entry = (code: string, at: number) => ({ product: { code }, source: {}, at }) as unknown as RecentLookup;

  it('keeps the newest first, each product once, and at most 20', () => {
    let list: RecentLookup[] = [];
    for (let i = 0; i < 25; i++) list = addRecent(list, entry(String(i), i));
    list = addRecent(list, entry('20', 99));
    expect(list).toHaveLength(MAX_RECENT);
    expect(list[0]).toMatchObject({ product: { code: '20' }, at: 99 });
    expect(list.filter((r) => r.product.code === '20')).toHaveLength(1);
  });
});
