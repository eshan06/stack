/**
 * Development builds only: an invisible line with the scan log's row counts, so the Maestro
 * flow can check that Delete my data empties it. No screen shows the log itself yet, and
 * release builds render nothing.
 */
import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { scanLog } from '../../data/scanLogStore';

export function ScanLogProbe() {
  const [text, setText] = useState('scan log loading');
  useFocusEffect(
    useCallback(() => {
      let live = true;
      void (async () => {
        const log = await scanLog();
        const n = log ? await log.count() : null;
        if (live) setText(n ? `scan log ${n.scans} scans ${n.products} products ${n.events} events` : 'scan log unavailable');
      })();
      return () => {
        live = false;
      };
    }, []),
  );
  if (!__DEV__) return null;
  return (
    <Text style={styles.probe} testID="scan-log-probe">
      {text}
    </Text>
  );
}

const styles = StyleSheet.create({
  probe: { position: 'absolute', left: 0, bottom: 0, width: 1, height: 1, opacity: 0.01, fontSize: 1 },
});
