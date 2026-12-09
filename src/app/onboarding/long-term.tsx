/**
 * Onboarding, "stack creates long-term results" (approved commit-version board 7), right after
 * the last question, the goals: two drawn charts, with stack against on your own, for a stack's
 * Clean score and for your lifts. Both are illustrations with no values; the title and every
 * curve are placeholders (src/core/placeholders.ts) until the beta measures them. Its button
 * starts Building your stack, so it says so.
 */
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { PLACEHOLDERS } from '../../core/placeholders';
import { ChartCard } from '../../features/onboarding/ChartCard';
import { TwoLineChart } from '../../features/onboarding/Charts';
import { Frame, Heading } from '../../features/onboarding/Frame';
import { useStep } from '../../features/onboarding/useStep';
import { PillButton } from '../../ui/components';
import { keepHyphens } from '../../ui/copy';
import { type } from '../../ui/theme';

export default function LongTermResults() {
  const { progress, advance } = useStep('long-term');

  return (
    <Frame
      testID="onboarding-long-term"
      back={{ label: 'Back', onPress: () => router.back() }}
      progress={progress}
      footer={
        <PillButton
          label="Build my stack"
          onPress={() => {
            advance();
            router.push('/onboarding/plan');
          }}
          testID="next"
        />
      }
    >
      <Heading title={keepHyphens(PLACEHOLDERS.longTermTitle)} />
      <ChartCard style={styles.first} testID="long-term-clean">
        <Text style={type.label}>{"YOUR STACK'S CLEAN SCORE"}</Text>
        <View style={styles.chart}>
          <TwoLineChart
            withStack={PLACEHOLDERS.longTermWithStack}
            onYourOwn={PLACEHOLDERS.longTermOnYourOwn}
            lo={60}
            hi={96}
            labels={['Month 1', 'Month 6']}
            accessibilityLabel="Clean score of a stack over six months: with stack it rises and holds, on your own it rises, then falls back below where it started. An illustration."
            testID="chart-clean"
          />
        </View>
      </ChartCard>
      <ChartCard style={styles.second} testID="long-term-lifts">
        <Text style={type.label}>YOUR LIFTS</Text>
        <View style={styles.chart}>
          <TwoLineChart
            withStack={PLACEHOLDERS.liftsWithStack}
            onYourOwn={PLACEHOLDERS.liftsOnYourOwn}
            lo={30}
            hi={90}
            labels={['Now', 'Later']}
            ownLabelDrop={34}
            accessibilityLabel="Your lifts over time: both climb, with stack climbs faster and ends well above on your own. An illustration, with no values."
            testID="chart-lifts"
          />
        </View>
      </ChartCard>
    </Frame>
  );
}

const styles = StyleSheet.create({
  // The board's first card is 196 down, 26 under the title; the second 16 under the first.
  first: { marginTop: 26 },
  second: { marginTop: 16 },
  chart: { marginTop: 12, alignItems: 'center' },
});
