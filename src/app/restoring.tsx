/**
 * Bringing your stack back (approved accounts board 16): only while a new phone downloads the
 * account's backup and takes it in, with the system spinner, then Welcome back. If the backup
 * cannot be read, the phone signs out again and Welcome says why, so trying again starts clean.
 */
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PROVIDER_NAMES } from '../core/account';
import { useAccount } from '../data/account/Account';
import { postNotice } from '../features/account/accountCopy';
import { Mascot } from '../ui/Mascot';
import { colors, type, unbounded } from '../ui/theme';
import { nav } from '../ui/nav';

export default function Restoring() {
  const account = useAccount();
  const insets = useSafeAreaInsets();
  const { whenSynced, signOut } = account;

  useEffect(() => {
    let live = true;
    void whenSynced().then(async (result) => {
      if (!live) return;
      if (result.kind === 'synced' || result.kind === 'unchanged') {
        nav.replace('/welcome-back');
        return;
      }
      postNotice(result.kind === 'unreadable' ? 'restore-newer' : 'restore-failed');
      await signOut();
      if (live) nav.back();
    });
    return () => {
      live = false;
    };
  }, [whenSynced, signOut]);

  const provider = account.status === 'signed-in' ? PROVIDER_NAMES[account.provider] : null;
  return (
    <View style={[styles.screen, { paddingTop: insets.top, paddingBottom: insets.bottom }]} testID="restoring">
      <View style={styles.block}>
        <Mascot width={120} face="down" />
        <Text style={styles.title} accessibilityRole="header">
          Bringing your stack back.
        </Text>
        {provider ? <Text style={[type.body, styles.sub]}>Signed in with {provider}.</Text> : null}
        <View style={styles.spinner} accessible accessibilityRole="progressbar" accessibilityLabel="Restoring your stack">
          <ActivityIndicator color={colors.good} style={styles.spin} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background, paddingHorizontal: 28 },
  // The board's block runs from 236 to 552 of 844: its middle is 34.5 above the safe area's.
  block: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingBottom: 69 },
  title: { marginTop: 36, ...unbounded(24, 29, -0.48), color: colors.text, textAlign: 'center' },
  sub: { marginTop: 10, textAlign: 'center' },
  spinner: { marginTop: 45, width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
  // The system spinner, at the board's 28.
  spin: { transform: [{ scale: 1.4 }] },
});
