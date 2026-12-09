/**
 * Onboarding, the result (approved commit-version board 14, onboarding v3 board 16): one big
 * statement of how they will look or feel by a target date, for the most tangible goal picked
 * (looking leaner, building muscle, more energy, then feeling better), and a second goal picked in
 * a card under it. With no goal, the stack's own Clean target and date instead, which are real. No
 * grams, pounds or bodies; the target date is a placeholder (src/core/placeholders.ts).
 *
 * Continue opens Save your progress (board 15), right before the paywall, or the paywall itself
 * for someone already signed in.
 */
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { whenIdle } from '../../core/transitions';
import { useAccess } from '../../data/Access';
import { useAccount } from '../../data/account/Account';
import { track } from '../../data/telemetry';
import { resultSecond, resultText } from '../../features/onboarding/answers';
import { Frame } from '../../features/onboarding/Frame';
import { useEstimate } from '../../features/onboarding/useEstimate';
import { useStep } from '../../features/onboarding/useStep';
import { Card, PillButton, TintIcon } from '../../ui/components';
import { Mascot } from '../../ui/Mascot';
import { colors, fonts, type, unbounded } from '../../ui/theme';
import { nav } from '../../ui/nav';
import { Text } from '../../ui/Text';

export default function TheResult() {
  const { workouts, weekly, goals, blockers, kinds, finishOnboarding } = useAccess();
  const account = useAccount();
  const estimate = useEstimate();
  const { progress, advance } = useStep('result');
  const today = new Date();
  const text = resultText(goals, estimate, today);
  const second = resultSecond(goals, today);
  // A phone as short as an SE (Welcome's rule) tightens the spacing so nothing hides under the footer.
  const small = useWindowDimensions().height < 740;

  const go = () => {
    // The gender and the why stay on this phone, so neither is in this event.
    track({ name: 'onboarding_answers', props: { workouts, weekly, goals, blockers, kinds } });
    advance();
    if (account.status !== 'signed-in') {
      nav.push('/onboarding/save');
      return;
    }
    nav.push('/paywall');
    // Onboarding closes once the paywall has faded in over it.
    void whenIdle(finishOnboarding);
  };

  return (
    <Frame
      testID="onboarding-result"
      back={{ label: 'Back', onPress: () => nav.back() }}
      progress={progress}
      footer={<PillButton label="Continue" onPress={go} testID="next" />}
    >
      <View style={[styles.mascot, small && styles.mascotSmall]}>
        <Mascot width={100} face="huh" pose="tilt" />
      </View>
      <Text kind="display" style={[styles.headline, small && styles.headlineSmall]} accessibilityRole="header" testID="result-headline">
        {text.before}
        <Text kind="display" style={styles.highlight}>{text.highlight}</Text>
        {keepLastWord(text.after)}
      </Text>
      <Text kind="body" style={styles.sub} lineBreakStrategyIOS="push-out" testID="result-sub">
        {text.sub}
      </Text>
      {second ? (
        <View style={[styles.second, small && styles.secondSmall]} accessible accessibilityLabel={`${second.title}. ${second.detail}`} testID="result-second">
          <Card style={styles.secondCard}>
            <TintIcon icon={second.icon} color={second.color} alpha={0.16} size={40} iconSize={20} strokeWidth={2.2} />
            <View style={styles.secondText}>
              <Text kind="body" style={type.rowTitle}>{second.title}</Text>
              <Text kind="body" style={[type.secondary, styles.secondDetail]}>{second.detail}</Text>
            </View>
          </Card>
        </View>
      ) : null}
    </Frame>
  );
}

/**
 * The headline is nested text, which iOS's push-out line breaking leaves alone, so a non-breaking space
 * keeps its last word off a line of its own: "realistic target." wraps together, as on the board.
 */
function keepLastWord(s: string): string {
  return s.replace(/ (\S+)$/, '\u00A0$1');
}

const styles = StyleSheet.create({
  // The board's mascot is 196 down, the headline 356 down, 24 in from each side.
  mascot: { marginTop: 84, alignItems: 'center' },
  mascotSmall: { marginTop: 40 },
  headline: { ...unbounded(28, 34, -0.56), color: colors.text, textAlign: 'center', marginTop: 39, marginHorizontal: 4 },
  headlineSmall: { marginTop: 32 },
  highlight: { color: colors.good },
  sub: { marginTop: 16, marginHorizontal: 4, fontFamily: fonts.manrope600, fontSize: 16, lineHeight: 23, color: colors.soft, textAlign: 'center' },
  // A second goal: a card 40 under the line above (the board's 556), its icon and two lines.
  second: { marginTop: 40 },
  secondCard: { paddingVertical: 14, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12 },
  secondSmall: { marginTop: 24 },
  secondText: { flex: 1 },
  secondDetail: { marginTop: 2 },
});
