/** Delete my data (approved design 6b): one confirm, since there is no account to restore from. */
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useAccess } from '../data/Access';
import { useAppState } from '../data/AppState';
import { resetTelemetry } from '../data/telemetry';
import { PillButton, TintIcon } from '../ui/components';
import { Sheet } from '../ui/Sheet';
import { colors, fonts, type, unbounded } from '../ui/theme';

export default function DeleteData() {
  const { deleteAll } = useAppState();
  const { forgetAnswers } = useAccess();
  const [deleting, setDeleting] = useState(false);
  const [failed, setFailed] = useState(false);
  const confirm = async () => {
    setDeleting(true);
    setFailed(false);
    try {
      await deleteAll();
      await forgetAnswers();
      resetTelemetry();
      router.back();
    } catch {
      setFailed(true);
      setDeleting(false);
    }
  };
  return (
    <Sheet label="Delete my data" testID="delete-sheet">
      <View style={styles.body}>
        <TintIcon icon="trash" color={colors.bad} alpha={0.16} size={52} iconSize={24} strokeWidth={2} />
        <Text style={styles.title} accessibilityRole="header">
          Delete everything?
        </Text>
        <Text style={[type.body, styles.text]}>
          Your stack, scan history, avoid list and settings go. Labels you shared stay, with no name on them, and your plan
          stays with your Apple Account. There&apos;s no account here, so there&apos;s no copy to bring back.
        </Text>
        {failed ? (
          <Text style={[type.body, styles.text, { color: colors.bad }]} accessibilityRole="alert">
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
      <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.keep} testID="keep-data">
        <Text style={styles.keepText}>Keep it</Text>
      </Pressable>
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
  pill: { marginTop: 28 },
  keep: { marginTop: 6, alignSelf: 'center', paddingHorizontal: 16, paddingVertical: 10 },
  keepText: { fontFamily: fonts.manrope700, fontSize: 15, lineHeight: 24, color: colors.text },
});
