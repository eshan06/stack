/**
 * Development builds only: an invisible line with the scan log's row counts, so the Maestro
 * flows can check that Delete my data empties it, that a store button writes a swap and that
 * the stack keeps its changes. Release builds render nothing. It reads the log again
 * whenever its screen is focused and whenever the app comes back from another app, such as
 * the browser a store link opened.
 */
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { AppState, StyleSheet } from 'react-native';

import { scanLog } from '../../data/scanLogStore';
import { Text } from '../../ui/Text';

export function ScanLogProbe() {
  const [text, setText] = useState('scan log loading');
  useFocusEffect(
    useCallback(() => {
      let live = true;
      const read = async () => {
        const log = await scanLog();
        const n = log ? await log.count() : null;
        if (live) setText(n ? `scan log ${n.scans} scans ${n.products} products ${n.events} events ${n.swaps} swaps ${n.stack_events} stack` : 'scan log unavailable');
      };
      void read();
      const sub = AppState.addEventListener('change', (state) => {
        if (state === 'active') void read();
      });
      return () => {
        live = false;
        sub.remove();
      };
    }, []),
  );
  if (!__DEV__) return null;
  return (
    <Text kind="body" style={styles.probe} testID="scan-log-probe">
      {text}
    </Text>
  );
}

const styles = StyleSheet.create({
  probe: { position: 'absolute', left: 0, top: 0, width: 200, height: 10, fontSize: 8, color: 'transparent' },
});
