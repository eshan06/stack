/**
 * Onboarding, "Your stack has great potential" (approved onboarding v2 board 10), the first
 * chart built from their own answers: the stack's estimated Clean score today and after each
 * weekly swap, the biggest first, from the real catalog (src/core/estimate.ts). The share in the
 * line under it is a placeholder (src/core/placeholders.ts). With nothing to estimate ("Nothing
 * yet", or only other supplements) the card says the chart starts with a scan.
 */
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { PLACEHOLDERS } from '../../core/placeholders';
import { ChartCard } from '../../features/onboarding/ChartCard';
import { PotentialChart } from '../../features/onboarding/Charts';
import { Frame, Heading } from '../../features/onboarding/Frame';
import { useEstimate } from '../../features/onboarding/useEstimate';
import { useStep } from '../../features/onboarding/useStep';
import { PillButton } from '../../ui/components';
import { colors, fonts, type } from '../../ui/theme';

export default function GreatPotential() {
  const { progress, advance } = useStep('potential');
  const estimate = useEstimate();
  const first = estimate?.path[0];
  const last = estimate?.path[estimate.path.length - 1];

  return (
    <Frame
      testID="onboarding-potential"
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
      <Heading title="Your stack has great potential." />
      <ChartCard style={styles.card} testID="potential-card">
        <View style={styles.head}>
          <Text style={type.label}>{"YOUR STACK'S CLEAN SCORE"}</Text>
          {estimate ? (
            <Text style={styles.range} testID="potential-range">
              {first} to <Text style={styles.good}>{last}</Text>
            </Text>
          ) : null}
        </View>
        {estimate ? (
          <View style={styles.chart}>
            <PotentialChart path={estimate.path} dates={estimate.dates} />
          </View>
        ) : (
          <Text style={[type.body, styles.empty]}>{"Scan what you take and I'll chart your stack here, the biggest swap first."}</Text>
        )}
        <Text style={styles.claim}>
          <Text style={styles.good}>{PLACEHOLDERS.firstWeekShare}</Text> {PLACEHOLDERS.firstWeekClaim} {"It's the one that moves your score most."}
        </Text>
      </ChartCard>
    </Frame>
  );
}

const styles = StyleSheet.create({
  // The board's card is 232 down, 62 under the title.
  card: { marginTop: 62 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 },
  range: { fontFamily: fonts.manrope800, fontSize: 13, lineHeight: 16, color: colors.soft, fontVariant: ['tabular-nums'] },
  good: { color: colors.good },
  chart: { marginTop: 14, alignItems: 'center' },
  empty: { marginTop: 14 },
  // The board balances the claim over three short lines; React Native has no balanced wrapping, so the
  // claim keeps the board's column width.
  claim: { marginTop: 14, alignSelf: 'center', maxWidth: 244, fontFamily: fonts.manrope700, fontSize: 15, lineHeight: 22, color: colors.soft, textAlign: 'center' },
});
