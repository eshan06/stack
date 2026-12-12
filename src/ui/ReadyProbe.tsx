/**
 * Development builds only: an invisible line, "ready <pathname>", that shows once the launch intro
 * is gone and the navigation to the current screen has settled, so the Maestro flows tap only when
 * the screen takes touches. It hides again at every navigation until that one settles.
 * Release builds render nothing.
 */
import { usePathname } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { settleAfterNavigation } from '../core/transitions';
import { Text } from './Text';

export function ReadyProbe({ introDone }: { introDone: boolean }) {
  const pathname = usePathname();
  // Each pathname change is a new navigation, so A -> B -> A waits for the last settle, not the first.
  const [nav, setNav] = useState({ pathname, id: 0 });
  if (nav.pathname !== pathname) setNav({ pathname, id: nav.id + 1 });
  const [settledId, setSettledId] = useState(-1);
  const id = nav.id;
  useEffect(() => {
    if (!__DEV__) return;
    let live = true;
    void settleAfterNavigation().then(() => live && setSettledId(id));
    return () => {
      live = false;
    };
  }, [id]);
  if (!__DEV__ || !introDone || nav.pathname !== pathname || settledId !== id) return null;
  return (
    <View pointerEvents="none" style={styles.box}>
      <Text kind="body" testID="app-ready" style={styles.text}>{`ready ${pathname}`}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { position: 'absolute', left: 0, top: 0, width: 200, height: 10 },
  text: { fontSize: 8, color: 'transparent' },
});
