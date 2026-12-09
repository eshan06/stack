/**
 * Onboarding, "With stack vs on your own" (approved onboarding v2 board 8), right after "What's
 * stopping you?": two bars, 1x on your own against stack's multiple. The title, the multiple and
 * the line under the bars are placeholders (src/core/placeholders.ts).
 */
import { router } from 'expo-router';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { PLACEHOLDERS } from '../../core/placeholders';
import { ChartCard } from '../../features/onboarding/ChartCard';
import { Frame, Heading } from '../../features/onboarding/Frame';
import { useStep } from '../../features/onboarding/useStep';
import { PillButton } from '../../ui/components';
import { colors, fonts, type, unbounded } from '../../ui/theme';

export default function WithStackVsOnYourOwn() {
  const { progress, advance } = useStep('versus');
  const multiple = `${PLACEHOLDERS.swapMultiplier}x`;
  // A phone as short as an SE (Welcome's rule) tightens the spacing so nothing hides under the footer.
  const small = useWindowDimensions().height < 740;

  return (
    <Frame
      testID="onboarding-versus"
      back={{ label: 'Back', onPress: () => router.back() }}
      progress={progress}
      footer={
        <PillButton
          label="Next"
          onPress={() => {
            advance();
            router.push('/onboarding/take');
          }}
          testID="next"
        />
      }
    >
      <Heading title={PLACEHOLDERS.versusTitle} />
      <ChartCard style={[styles.card, small && styles.cardSmall]} testID="versus-card">
        <View
          style={styles.columns}
          accessible
          accessibilityRole="image"
          accessibilityLabel={`Cleaner swaps in the first month: 1x on your own, ${multiple} with stack.`}
        >
          <Column name="On your own" label="1x" height={68} fill="#45474D" ink={colors.text} />
          <Column name="With stack" label={multiple} height={204} fill={colors.good} ink={colors.background} />
        </View>
        <Text style={styles.claim}>I read every label. You just pick.</Text>
        <Text style={[type.secondary, styles.note]} lineBreakStrategyIOS="push-out">{PLACEHOLDERS.versusNote}</Text>
      </ChartCard>
    </Frame>
  );
}

function Column({ name, label, height, fill, ink }: { name: string; label: string; height: number; fill: string; ink: string }) {
  return (
    <View style={styles.column}>
      <Text style={styles.name}>{name}</Text>
      <View style={[styles.bar, { height, backgroundColor: fill }]}>
        <Text style={[styles.multiple, { color: ink }]}>{label}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // The board's card is 232 down, 62 under the title.
  card: { marginTop: 62 },
  cardSmall: { marginTop: 24 },
  columns: { flexDirection: 'row', gap: 12, paddingTop: 4, paddingHorizontal: 18 },
  column: {
    flex: 1,
    minWidth: 0,
    height: 268,
    paddingTop: 14,
    paddingHorizontal: 10,
    paddingBottom: 10,
    borderRadius: 18,
    backgroundColor: colors.surface2,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  name: { fontFamily: fonts.manrope800, fontSize: 15, lineHeight: 20, color: colors.text, textAlign: 'center' },
  bar: { alignSelf: 'stretch', borderRadius: 12, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 12 },
  multiple: { ...unbounded(22, 26, -0.44), fontVariant: ['tabular-nums'] },
  claim: { marginTop: 18, fontFamily: fonts.manrope800, fontSize: 15, lineHeight: 20, color: colors.text, textAlign: 'center' },
  note: { marginTop: 4, textAlign: 'center', lineHeight: 19 },
});
