/**
 * Sign out (approved accounts board 10): everything stays on this phone, and it stops backing up.
 * A change not yet backed up is sent first, as long as that takes no more than a few seconds.
 */
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useAccount } from '../data/account/Account';
import { PillButton, TintIcon } from '../ui/components';
import { Sheet, SheetLink } from '../ui/Sheet';
import { colors, type, unbounded } from '../ui/theme';
import { accountHome } from '../ui/drawnGate';
import { nav } from '../ui/nav';
import { Text } from '../ui/Text';

export default function SignOut() {
  const { signOut } = useAccount();
  const [busy, setBusy] = useState(false);
  const confirm = async () => {
    setBusy(true);
    await signOut();
    // Back past Account, which has nothing to show signed out: to Profile, or to the paywall it was opened from.
    nav.dismissTo(accountHome());
  };
  return (
    <Sheet label="Sign out?" testID="sign-out-sheet">
      <View style={styles.body}>
        <TintIcon icon="logout" color={colors.muted} alpha={0.16} size={52} iconSize={24} strokeWidth={2} />
        <Text kind="title" style={styles.title} accessibilityRole="header">
          Sign out?
        </Text>
        <Text kind="body" style={[type.body, styles.text]}>Your stack stays on this phone. New changes aren&apos;t backed up until you sign in again.</Text>
      </View>
      <PillButton label="Sign out" disabled={busy} onPress={() => void confirm()} style={styles.pill} testID="confirm-sign-out" />
      <SheetLink label="Stay signed in" onPress={() => nav.back()} testID="stay-signed-in" />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { marginTop: 22, alignItems: 'center' },
  title: { marginTop: 16, ...unbounded(20, 25, -0.2), color: colors.text, textAlign: 'center' },
  // The board balances the line over three; React Native has no balanced wrapping, so the text
  // keeps a column that breaks into three even lines, with no word left alone on the last.
  text: { marginTop: 8, maxWidth: 236, textAlign: 'center' },
  pill: { marginTop: 28 },
});
