/**
 * Onboarding, the result (approved onboarding v2 board 13): one big statement of how they will
 * look or feel, for the first goal picked, by a target date, then the paywall. With no goal, the
 * stack's own Clean target and date instead, which are real. No grams, pounds or bodies; the
 * target date is a placeholder (src/core/placeholders.ts).
 */
import { router } from 'expo-router';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { whenIdle } from '../../core/transitions';
import { useAccess } from '../../data/Access';
import { track } from '../../data/telemetry';
import { resultText } from '../../features/onboarding/answers';
import { Frame } from '../../features/onboarding/Frame';
import { useEstimate } from '../../features/onboarding/useEstimate';
import { useStep } from '../../features/onboarding/useStep';
import { PillButton } from '../../ui/components';
import { Mascot } from '../../ui/Mascot';
import { colors, fonts, type, unbounded } from '../../ui/theme';

export default function TheResult() {
  const { workouts, goals, blockers, kinds, finishOnboarding } = useAccess();
  const estimate = useEstimate();
  const { progress, advance } = useStep('result');
  const text = resultText(goals, estimate, new Date());
  // A phone as short as an SE (Welcome's rule) tightens the spacing so nothing hides under the footer.
  const small = useWindowDimensions().height < 740;

  const go = () => {
    track({ name: 'onboarding_answers', props: { workouts, goals, blockers, kinds } });
    advance();
    router.push('/paywall');
    // Onboarding closes once the paywall has faded in over it.
    void whenIdle(finishOnboarding);
  };

  return (
    <Frame
      testID="onboarding-result"
      back={{ label: 'Back', onPress: () => router.back() }}
      progress={progress}
      footer={
        <>
          <Text style={[type.secondary, styles.footnote]} lineBreakStrategyIOS="push-out">{"A target, not a promise. I fix what's on the label; the training is still on you."}</Text>
          <PillButton label="Continue" onPress={go} testID="next" />
        </>
      }
    >
      <View style={[styles.mascot, small && styles.mascotSmall]}>
        <Mascot width={100} face="huh" pose="tilt" />
      </View>
      <Text style={[styles.headline, small && styles.headlineSmall]} accessibilityRole="header" testID="result-headline">
        {text.before}
        <Text style={styles.highlight}>{text.highlight}</Text>
        {keepLastWord(text.after)}
      </Text>
      <Text style={styles.sub} lineBreakStrategyIOS="push-out" testID="result-sub">
        {text.sub}
      </Text>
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
  // The board's mascot is 208 down, the headline 370 down, 24 in from each side.
  mascot: { marginTop: 96, alignItems: 'center' },
  mascotSmall: { marginTop: 40 },
  headline: { ...unbounded(28, 34, -0.56), color: colors.text, textAlign: 'center', marginTop: 41, marginHorizontal: 4 },
  headlineSmall: { marginTop: 32 },
  highlight: { color: colors.good },
  sub: { marginTop: 16, marginHorizontal: 4, fontFamily: fonts.manrope600, fontSize: 16, lineHeight: 23, color: colors.soft, textAlign: 'center' },
  footnote: { marginHorizontal: 12, marginBottom: 40, textAlign: 'center', lineHeight: 19 },
});
