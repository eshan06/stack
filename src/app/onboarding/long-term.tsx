/**
 * Onboarding, "Your stack, one swap a week." (approved App Store fixes board b01), right after the
 * why: the stack's Clean score today, then after each swap a week apart, then the person's own
 * goals and why with what stack does about each on every label. No outcome is promised and no
 * curve is made up: the path after each swap is the real estimate (src/core/estimate.ts), and it
 * starts at the plan's "Typical today" (a beta placeholder the project owner kept, src/core/placeholders.ts).
 * With nothing picked that has a swap, the chart card is left out. Its button starts Building
 * your stack, so it says so.
 */
import { StyleSheet, View } from 'react-native';

import { goalRows, longTermPath } from '../../features/onboarding/answers';
import { ChartCard } from '../../features/onboarding/ChartCard';
import { PathChart } from '../../features/onboarding/Charts';
import { Frame, Heading } from '../../features/onboarding/Frame';
import { useEstimate } from '../../features/onboarding/useEstimate';
import { useStep } from '../../features/onboarding/useStep';
import { useAccess } from '../../data/Access';
import { nav } from '../../ui/nav';
import { Card, PillButton, Row, TintIcon } from '../../ui/components';
import { type } from '../../ui/theme';
import { Text } from '../../ui/Text';

export default function LongTermResults() {
  const { progress, advance } = useStep('long-term');
  const { goals, why } = useAccess();
  const path = longTermPath(useEstimate());
  const rows = goalRows(goals, why);
  const said = path ? path.points.map((p, i) => `${p} ${i === 0 ? 'today' : `by ${path.labels[i]}`}`).join(', ') : '';

  return (
    <Frame
      testID="onboarding-long-term"
      back={{ label: 'Back', onPress: () => nav.back() }}
      progress={progress}
      footer={
        <PillButton
          label="Build my stack"
          onPress={() => {
            advance();
            nav.push('/onboarding/plan');
          }}
          testID="next"
        />
      }
    >
      {/* Broken after the comma, so "week." never sits alone on the second line. */}
      <Heading title={'Your stack,\none swap a week.'} />
      {path ? (
        <ChartCard style={styles.chartCard} testID="long-term-clean">
          <Text kind="label" style={type.label}>{"YOUR STACK'S CLEAN SCORE"}</Text>
          <View style={styles.chart}>
            <PathChart points={path.points} labels={path.labels} accessibilityLabel={`Your stack's Clean score: ${said}, one swap a week.`} testID="chart-clean" />
          </View>
          <Text kind="body" style={[type.secondary, styles.caption]} testID="long-term-caption">
            {path.caption}
          </Text>
        </ChartCard>
      ) : null}
      <Text kind="label" style={[type.label, styles.goalLabel]}>YOUR GOAL, IN YOUR WORDS</Text>
      <Card style={styles.goalCard}>
        {rows.map((r, i) => (
          <Row key={r.key} first={i === 0} height={60} style={styles.goalRow} testID={`long-term-${r.key}`}>
            <TintIcon icon={r.icon} color={r.color} alpha={0.16} size={36} iconSize={18} strokeWidth={2.2} />
            <View style={styles.goalText}>
              <Text kind="body" style={type.rowTitle}>{r.title}</Text>
              <Text kind="body" style={[type.secondary, styles.goalDetail]}>{r.detail}</Text>
            </View>
          </Row>
        ))}
      </Card>
    </Frame>
  );
}

const styles = StyleSheet.create({
  // The board's chart card is 26 under the title, its label 26 under the card, the goals 4 under that.
  chartCard: { marginTop: 26, paddingBottom: 14 },
  chart: { marginTop: 6, alignItems: 'center' },
  caption: { marginTop: 4 },
  goalLabel: { marginTop: 26 },
  goalCard: { marginTop: 4, paddingHorizontal: 16, paddingVertical: 0 },
  goalRow: { paddingVertical: 11 },
  goalText: { flex: 1 },
  goalDetail: { marginTop: 2 },
});
