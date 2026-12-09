/**
 * Welcome (approved M6 board 1, the handoff's Welcome, without chips): the wordmark, the mascot,
 * the promise, Get started, and Restore a purchase for someone who already subscribes on this
 * Apple Account (there are no accounts to sign in to).
 */
import { router } from 'expo-router';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { useAccess } from '../data/Access';
import { Frame, FooterLink } from '../features/onboarding/Frame';
import { useRestore } from '../features/onboarding/useRestore';
import { useStep } from '../features/onboarding/useStep';
import { PillButton } from '../ui/components';
import { Mascot } from '../ui/Mascot';
import { Toast } from '../ui/Toast';
import { colors, type, unbounded } from '../ui/theme';

export default function Welcome() {
  const { height } = useWindowDimensions();
  const { ready } = useAccess();
  const { restore, restoring, toast, toastBottom } = useRestore('welcome');
  // A phone as short as an SE draws the mascot smaller, so nothing scrolls.
  const small = height < 740;

  // Shown only once the saved answers have loaded: before that, Welcome may be on its way out.
  const { advance } = useStep('welcome', ready);

  return (
    <Frame
      testID="welcome"
      contentStyle={styles.content}
      footer={
        <>
          <PillButton
            label="Get started"
            onPress={() => {
              advance();
              router.push('/onboarding/scan');
            }}
            testID="get-started"
          />
          <FooterLink label={restoring ? 'Restoring' : 'Restore a purchase'} onPress={restore} disabled={restoring} testID="restore" />
        </>
      }
      overlay={<Toast message={toast} bottom={toastBottom} />}
    >
      <Text style={[type.wordmark, styles.wordmark]} accessibilityRole="header">
        stack
      </Text>
      <View style={[styles.mascot, { marginTop: small ? 32 : 68 }]}>
        <Mascot width={small ? 140 : 176} />
      </View>
      <View style={[styles.copy, { marginTop: small ? 30 : 54 }]}>
        <Text style={styles.title}>{'I read labels.\nYou lift.'}</Text>
        <Text style={[type.body, styles.body]}>Scan any bar, powder or pre-workout. Get a straight answer.</Text>
      </View>
    </Frame>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 28 },
  // 60 from the top of the board's 390 by 844 frame, whose safe area starts at 47.
  wordmark: { textAlign: 'center', marginTop: 7 },
  mascot: { alignItems: 'center' },
  copy: {},
  title: { ...unbounded(28, 32, -0.56), color: colors.text },
  body: { marginTop: 14 },
});
