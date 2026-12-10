/**
 * Onboarding, Save your progress (approved accounts boards 2 and 3): after the result and before
 * the paywall, as Cal AI places it. Sign in with Apple or Google to back up the stack and scan
 * history, or skip; signing in is never required. Either way the paywall comes next. A toast
 * says so when Apple, Google or the API cannot be reached; closing their sheet says nothing.
 */
import { useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';

import { whenIdle } from '../../core/transitions';
import { useAccess } from '../../data/Access';
import { SAVE_LINE } from '../../features/account/accountCopy';
import { SignInButtons } from '../../features/account/SignInButtons';
import { useSignIn } from '../../features/account/useSignIn';
import { FooterAsk, Frame, Heading } from '../../features/onboarding/Frame';
import { useStep } from '../../features/onboarding/useStep';
import { Mascot } from '../../ui/Mascot';
import { Toast } from '../../ui/Toast';
import { nav } from '../../ui/nav';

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
          <FooterAsk question="Sign in later?" action="Skip" onPress={toPaywall} disabled={busy} testID="skip-sign-in" />
        </>
      }
      // 38 above the Apple button, as on the board.
      overlay={<Toast message={toast} bottom={footer + 38} />}
    >
      <Heading title="Save your progress." body={SAVE_LINE} />
      <View style={[styles.mascot, small && styles.mascotSmall]}>
        <Mascot width={small ? 132 : 176} />
      </View>
    </Frame>
  );
}

const styles = StyleSheet.create({
  // The board's mascot is 300 down, the title 112.
  mascot: { marginTop: 128, alignItems: 'center' },
  mascotSmall: { marginTop: 40 },
});
