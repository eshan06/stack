/**
 * Development builds only: stack://seed/<name> replaces the scan log with a seeded one
 * (src/data/seed.ts) and opens Home. The Maestro flows and the hand checks use it; a release
 * build sends the link to Home and changes nothing.
 */
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { offsetAt } from '../../core/weeks';
import { useAppState } from '../../data/AppState';
import { isSeedName, seedPlan } from '../../data/seed';
import { writeSeed } from '../../data/scanLogStore';
import { colors } from '../../ui/theme';

export default function SeedLink() {
  const { name } = useLocalSearchParams<{ name: string }>();
  const { ready, rules, catalog, avoidList } = useAppState();
  const [done, setDone] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  // One run per link: rules or the catalog arriving later must not seed again.
  const started = useRef(false);

  useEffect(() => {
    if (!__DEV__ || !ready || !name || !isSeedName(name) || started.current) return;
    started.current = true;
    const now = Date.now();
    const plan = seedPlan(name, { catalog, rules, avoid: avoidList, now, offset: offsetAt(now) });
    writeSeed(plan)
      .then((written) => {
        if (!written) throw new Error('the scan log could not be opened');
        setDone(true);
        router.replace('/');
      })
      .catch((e: unknown) => {
        console.warn('seed failed', e);
        setFailed(e instanceof Error ? e.message : String(e));
      });
  }, [ready, name, rules, catalog, avoidList]);

  if (!__DEV__ || !name || !isSeedName(name)) return <Redirect href="/" />;
  return (
    <View style={styles.screen}>
      {failed ? (
        <Text style={styles.failed}>Seed failed: {failed}</Text>
      ) : done ? null : (
        <ActivityIndicator color={colors.muted} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  failed: { color: colors.muted, padding: 24, textAlign: 'center' },
  screen: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
});
