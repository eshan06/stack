/**
 * Welcome (approved M6 board 1, the handoff's Welcome, without chips; accounts board 14): the
 * wordmark, the mascot, the promise, Get started, and "Already have an account? Sign in" for a
 * new phone or a reinstall, whose sheet also holds Restore a purchase.
 */
import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAccess } from '../data/Access';
import { takeNotice } from '../features/account/accountCopy';
import { FooterAsk, Frame } from '../features/onboarding/Frame';
import { useStep } from '../features/onboarding/useStep';
import { PillButton } from '../ui/components';
import { Mascot } from '../ui/Mascot';
import { Toast, useToast } from '../ui/Toast';
import { colors, type, unbounded } from '../ui/theme';
import { nav } from '../ui/nav';
import { Text } from '../ui/Text';

export default function Welcome() {
  const { height } = useWindowDimensions();
  const { ready } = useAccess();
  const insets = useSafeAreaInsets();
  const [toast, show] = useToast();
  // A phone as short as an SE draws the mascot smaller, so nothing scrolls.
  const small = height < 740;

  // Back from Bringing your stack back when the backup didn't come: say why.
  useFocusEffect(
    useCallback(() => {
      const notice = takeNotice('restore-failed', 'restore-newer');
      if (notice === 'restore-newer') {
        show({ title: "Couldn't bring your stack back", detail: 'Update stack from the App Store, then sign in again.', icon: 'info', color: colors.caution });
      } else if (notice === 'restore-failed') {
        show({ title: "Couldn't bring your stack back", detail: 'Check your connection and sign in again.', icon: 'wifiOff', color: colors.bad });
      }
    }, [show]),
  );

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
              nav.push('/onboarding/gender');
            }}
            testID="get-started"
          />
          <FooterAsk question="Already have an account?" action="Sign in" onPress={() => nav.push('/onboarding/sign-in')} testID="sign-in" />
        </>
      }
      // Above the footer's pill and link.
      overlay={<Toast message={toast} bottom={Math.max(insets.bottom - 4, 16) + 112} />}
    >
      <Text kind="title" style={[type.wordmark, styles.wordmark]} accessibilityRole="header">
        stack
      </Text>
      <View style={[styles.mascot, { marginTop: small ? 32 : 68 }]}>
        <Mascot width={small ? 140 : 176} />
      </View>
      <View style={[styles.copy, { marginTop: small ? 30 : 54 }]}>
        <Text kind="display" style={styles.title}>{'I read labels.\nYou lift.'}</Text>
        <Text kind="body" style={[type.body, styles.body]}>Scan any bar, powder or pre-workout. Get a straight answer.</Text>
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
