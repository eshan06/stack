/**
 * Onboarding, Save your progress (approved accounts boards 2 and 3): after the result and before
 * the paywall, as Cal AI places it. Sign in with Apple or Google to back up the stack and scan
 * history, or not now; signing in is never required, and the screen says so (onboarding v3 board
 * 17): an Optional badge under the title, and Not now a full pill under the two sign-in buttons,
 * as easy to tap as they are. Either way the paywall comes next. A toast
 * says so when Apple, Google or the API cannot be reached; closing their sheet says nothing.
 */
import { useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';

import { whenIdle } from '../../core/transitions';
import { useAccess } from '../../data/Access';
import { SAVE_LINE } from '../../features/account/accountCopy';
import { SignInButtons } from '../../features/account/SignInButtons';
import { useSignIn } from '../../features/account/useSignIn';
import { Frame, Heading } from '../../features/onboarding/Frame';
import { useStep } from '../../features/onboarding/useStep';
import { PillButton } from '../../ui/components';
import { Icon } from '../../ui/Icon';
import { Mascot } from '../../ui/Mascot';
import { colors, fonts, tint } from '../../ui/theme';
import { Toast } from '../../ui/Toast';
import { nav } from '../../ui/nav';
import { Text } from '../../ui/Text';

export default function SaveYourProgress() {
  const { finishOnboarding } = useAccess();
  const { progress, advance } = useStep('save');
  const [footer, setFooter] = useState(0);
  // A phone as short as an SE (Welcome's rule) draws the mascot smaller, so nothing hides under the buttons.
  const small = useWindowDimensions().height < 740;

  const toPaywall = () => {
    advance();
    nav.push('/paywall');
    // Onboarding closes once the paywall has faded in over it.
    void whenIdle(finishOnboarding);
  };
  const { signIn, busy, toast } = useSignIn('onboarding', toPaywall);

  return (
    <Frame
      testID="onboarding-save"
      back={{ label: 'Back', onPress: () => nav.back() }}
      progress={progress}
      onFooterHeight={setFooter}
      footer={
        <>
          <SignInButtons onPress={signIn} busy={busy} />
          <PillButton label="Not now" color={colors.surface2} labelColor={colors.text} onPress={toPaywall} disabled={busy} style={styles.notNow} testID="skip-sign-in" />
        </>
      }
      // 38 above the Apple button, as on the board.
      overlay={<Toast message={toast} bottom={footer + 38} />}
    >
      <Heading title="Save your progress." body={SAVE_LINE} />
      <View style={styles.optional} accessible testID="sign-in-optional">
        <Icon name="check" size={16} color={colors.good} strokeWidth={2.6} />
        <Text kind="body" style={styles.optionalText}>Optional. stack works fully without it.</Text>
      </View>
      <View style={[styles.mascot, small && styles.mascotSmall]}>
        <Mascot width={small ? 132 : 176} />
      </View>
    </Frame>
  );
}

const styles = StyleSheet.create({
  // Onboarding v3 board 17: the Optional badge 16 under the line, the mascot 296 down.
  optional: { marginTop: 16, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 32, paddingHorizontal: 12, borderRadius: 16, backgroundColor: tint(colors.good, 0.12) },
  optionalText: { fontFamily: fonts.manrope800, fontSize: 14, lineHeight: 18, color: colors.good, flexShrink: 1 },
  mascot: { marginTop: 74, alignItems: 'center' },
  mascotSmall: { marginTop: 24 },
  // Not now sits as far under Google as Google sits under Apple.
  notNow: { marginTop: 14 },
});
