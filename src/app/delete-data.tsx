/**
 * Delete my data (approved design 6b; signed in, approved accounts board 13): one confirm. It
 * deletes only this phone's copy. Signed in, it also signs out first, after sending any change
 * not yet backed up, so the empty phone never backs itself up over the account's copy.
 */
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useAccess } from '../data/Access';
import { useAccount } from '../data/account/Account';
import { useAppState } from '../data/AppState';
import { resetTelemetry } from '../data/telemetry';
import { PillButton, TintIcon } from '../ui/components';
import { Sheet, SheetLink } from '../ui/Sheet';
import { colors, type, unbounded } from '../ui/theme';
import { nav } from '../ui/nav';
import { Text } from '../ui/Text';

export default function DeleteData() {
  const { deleteAll } = useAppState();
  const { forgetAnswers } = useAccess();
  const account = useAccount();
  // Kept from when the sheet opened, so the words don't change as it signs out.
  const [signedIn] = useState(account.status === 'signed-in');
  const [deleting, setDeleting] = useState(false);
  const [failed, setFailed] = useState(false);
  const confirm = async () => {
    setDeleting(true);
    setFailed(false);
    try {
      if (account.status === 'signed-in') await account.signOut();
      await deleteAll();
      await forgetAnswers();
      resetTelemetry();
      nav.back();
    } catch {
      setFailed(true);
      setDeleting(false);
    }
  };
  return (
    <Sheet label="Delete my data" testID="delete-sheet">
      <View style={styles.body}>
        <TintIcon icon="trash" color={colors.bad} alpha={0.16} size={52} iconSize={24} strokeWidth={2} />
        <Text kind="title" style={[styles.title, signedIn && styles.titleSignedIn]} accessibilityRole="header">
          {signedIn ? 'Delete everything on this phone?' : 'Delete everything?'}
        </Text>
        <Text kind="body" style={[type.body, styles.text, signedIn && styles.textSignedIn]}>
          {signedIn
            ? "Your stack, scan history, avoid list and settings go from this phone, and you're signed out. Your backup stays, so signing in brings it back."
            : "Your stack, scan history, avoid list and settings go. Labels you shared stay, with no name on them, and your plan stays with your Apple Account. You're not signed in, so nothing here is backed up."}
        </Text>
        {failed ? (
          <Text kind="body" style={[type.body, styles.text, { color: colors.bad }]} accessibilityRole="alert">
            Couldn&apos;t finish deleting. Try again.
          </Text>
        ) : null}
      </View>
      <PillButton
        label="Delete my data"
        color={colors.bad}
        disabled={deleting}
        onPress={() => void confirm()}
        style={styles.pill}
        testID="confirm-delete"
      />
      <SheetLink label="Keep it" onPress={() => nav.back()} testID="keep-data" />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { marginTop: 22, alignItems: 'center' },
  title: {
    marginTop: 16,
    ...unbounded(20, 25, -0.2),
    color: colors.text,
    textAlign: 'center',
  },
  // Narrower than the sheet so the two lines break evenly, as in the design.
  text: { marginTop: 8, maxWidth: 310, textAlign: 'center' },
  // Signed in (accounts board 13), the title and the text break where the board's balanced ones
  // do; React Native has no balanced wrapping, so each keeps that column width.
  titleSignedIn: { maxWidth: 240 },
  textSignedIn: { maxWidth: 252 },
  pill: { marginTop: 28 },
});
