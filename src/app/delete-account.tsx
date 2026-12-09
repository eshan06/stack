/**
 * Delete account (approved accounts board 11): the server deletes the backup for good and Apple's
 * sign-in is revoked, then the phone signs out and keeps its own copy. The subscription is
 * Apple's, so it keeps going; the row opens the App Store's page to manage it. Opened from the
 * paywall (App Store fixes board b04) there is no plan to keep going, so the row is left out, and
 * the paywall's link turning back to "Your data" says it is done. When the server cannot be
 * reached, nothing changes here and the sheet says so.
 */
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useAccess } from '../data/Access';
import { useAccount } from '../data/account/Account';
import { postNotice } from '../features/account/accountCopy';
import { PillButton, TintIcon } from '../ui/components';
import { Chevron } from '../ui/parts';
import { Sheet, SheetLink } from '../ui/Sheet';
import { colors, type, unbounded } from '../ui/theme';
import { accountHome } from '../ui/drawnGate';
import { nav } from '../ui/nav';
import { Text } from '../ui/Text';

export default function DeleteAccount() {
  const { deleteAccount } = useAccount();
  const { manage } = useAccess();
  // Kept from when the sheet opened: in the app (Profile), or over the paywall with no plan.
  const [inApp] = useState(() => accountHome() === '/profile');
  const [deleting, setDeleting] = useState(false);
  const [failed, setFailed] = useState(false);
  const confirm = async () => {
    setDeleting(true);
    setFailed(false);
    const out = await deleteAccount();
    if (out.kind !== 'done') {
      setFailed(true);
      setDeleting(false);
      return;
    }
    // Profile says so; the paywall's link turning back to "Your data" says so there.
    if (inApp) postNotice('account-deleted');
    nav.dismissTo(accountHome());
  };
  return (
    <Sheet label="Delete your account?" testID="delete-account-sheet">
      <View style={styles.body}>
        <TintIcon icon="trash" color={colors.bad} alpha={0.16} size={52} iconSize={24} strokeWidth={2} />
        <Text kind="title" style={styles.title} accessibilityRole="header">
          Delete your account?
        </Text>
        <Text kind="body" style={[type.body, styles.text]}>
          We delete your backup from our server for good and sign you out. Your stack stays on this phone.
        </Text>
        {failed ? (
          <Text kind="body" style={[type.body, styles.text, { color: colors.bad }]} accessibilityRole="alert" testID="delete-account-failed">
            Couldn&apos;t reach our server. Check your connection and try again.
          </Text>
        ) : null}
        {inApp ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Your subscription keeps going. Manage it in the App Store."
            onPress={() => void manage()}
            testID="manage-subscription"
            style={({ pressed }) => [styles.plan, pressed && { opacity: 0.7 }]}
          >
            <TintIcon icon="card" color={colors.caution} alpha={0.16} size={36} iconSize={18} strokeWidth={2.2} />
            <View style={styles.planText}>
              <Text kind="body" style={type.rowTitle}>Your subscription keeps going</Text>
              <Text kind="body" style={[type.secondary, styles.planLine]}>Manage it in the App Store.</Text>
            </View>
            <Chevron />
          </Pressable>
        ) : null}
      </View>
      <PillButton
        label="Delete account"
        color={colors.bad}
        disabled={deleting}
        onPress={() => void confirm()}
        style={styles.pill}
        testID="confirm-delete-account"
      />
      <SheetLink label="Keep it" onPress={() => nav.back()} testID="keep-account" />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { marginTop: 22, alignItems: 'center' },
  title: { marginTop: 16, ...unbounded(20, 25, -0.2), color: colors.text, textAlign: 'center' },
  // The board's balanced lines; React Native has no balanced wrapping, so the text keeps the
  // column width that breaks where the board does.
  text: { marginTop: 8, maxWidth: 247, textAlign: 'center' },
  plan: {
    marginTop: 16,
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: colors.surface,
  },
  planText: { flex: 1, minWidth: 0 },
  planLine: { marginTop: 2 },
  pill: { marginTop: 28 },
});
