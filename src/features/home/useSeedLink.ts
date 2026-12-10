/**
 * Development builds only: writes the seed a stack://seed/<name> link asked for (src/core/seedLink.ts)
 * while Home stays on screen. A release build ignores the parameter, so the link opens Home and
 * changes nothing.
 */
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';

import { pendingSeed } from '../../core/seedLink';
import { offsetAt } from '../../core/weeks';
import { useAppState } from '../../data/AppState';
import { isSeedName, seedPlan } from '../../data/seed';
import { writeSeed } from '../../data/scanLogStore';

export type SeedLinkState = { seeding: boolean; failed: string | null };

export function useSeedLink(): SeedLinkState {
  const params = useLocalSearchParams<{ seed?: string; at?: string }>();
  const { ready, rules, catalog, avoidList, setStoreWorld } = useAppState();
  // The opening last written (or failed), so rules or the catalog arriving later never seed again.
  const [written, setWritten] = useState<string | null>(null);
  const started = useRef<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const pending = __DEV__ ? pendingSeed(params, written, isSeedName) : null;

  const name = pending?.name;
  const key = pending?.key;

  useEffect(() => {
    if (!name || !key || !isSeedName(name) || !ready || started.current === key) return;
    started.current = key;
    setFailed(null);
    const now = Date.now();
    writeSeed(seedPlan(name, { catalog, rules, avoid: avoidList, now, offset: offsetAt(now) }))
      .then((done) => {
        if (!done) throw new Error('the scan log could not be opened');
        // The store seed's swaps are made up too; any other seed goes back to the real catalog.
        setStoreWorld(name === 'store');
      })
      .catch((e: unknown) => {
        console.warn('seed failed', e);
        setFailed(e instanceof Error ? e.message : String(e));
      })
      .finally(() => setWritten(key));
  }, [name, key, ready, rules, catalog, avoidList, setStoreWorld]);

  return { seeding: pending !== null, failed };
}
