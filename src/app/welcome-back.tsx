/**
 * Welcome back (approved accounts board 17): what came back from the backup, in Home's numbers
 * (the stack and its Clean score, the scans, the avoid list). Continue finishes onboarding, so the
 * app opens on Home, or on the paywall when the subscription has lapsed.
 */
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { bandFor } from '../core/gains';
import { useAccess } from '../data/Access';
import { useAppState } from '../data/AppState';
import { useLog } from '../data/LogState';
import { Frame } from '../features/onboarding/Frame';
import { Card, PillButton, Row, TintIcon } from '../ui/components';
import type { IconName } from '../ui/Icon';
import { Mascot } from '../ui/Mascot';
import { bandColor, colors, fonts, type, unbounded } from '../ui/theme';

export default function WelcomeBack() {
  const { finishOnboarding } = useAccess();
  const { rules, isAvoiding } = useAppState();
  const log = useLog();
  const insets = useSafeAreaInsets();
  const small = useWindowDimensions().height < 740;

  const n = log.stack.length;
  const clean = log.stackScore.clean;
  const avoiding = [
    ...rules.clean.rules.filter((r) => r.applies === 'opt-in' && isAvoiding(r)).map((r) => r.avoid?.title ?? r.title),
    ...rules.clean.rules.filter((r) => r.applies === 'switchable' && !isAvoiding(r)).map((r) => `${r.avoid?.title ?? r.title} off`),
  ];
  const scans = log.scans.length;

  return (
    <Frame
      testID="welcome-back"
      contentStyle={{ paddingTop: insets.top + (small ? 24 : 103) }}
      footer={<PillButton label="Continue" onPress={finishOnboarding} testID="continue" />}
    >
      <View style={styles.mascot}>
        <Mascot width={small ? 104 : 130} face="shades" />
      </View>
      <Text style={[styles.title, small && styles.titleSmall]} accessibilityRole="header">
        Welcome back.
      </Text>
      <Text style={[type.body, styles.sub]}>Everything&apos;s back on this phone.</Text>
      <Card style={[styles.card, small && styles.cardSmall]}>
        <Line first icon="layers" title="Your stack" testID="restored-stack">
          {n === 0 ? (
            <Text style={styles.value}>Empty</Text>
          ) : (
            <Text style={styles.value}>
              {n === 1 ? '1 product' : `${n} products`}
              {clean === null ? null : (
                <>
                  {', '}
                  <Text style={[styles.strong, { color: bandColor[bandFor(clean)] }]}>Clean {clean}</Text>
                </>
              )}
            </Text>
          )}
        </Line>
        <Line icon="history" title="Scan history" testID="restored-scans">
          <Text style={styles.value}>{scans === 1 ? '1 scan' : `${scans} scans`}</Text>
        </Line>
        <Line icon="ban" title="Avoid list" testID="restored-avoid">
          <Text style={styles.value} numberOfLines={2}>
            {avoiding.length ? avoiding.join(', ') : 'None'}
          </Text>
        </Line>
      </Card>
    </Frame>
  );
}

function Line({ icon, title, first, children, testID }: { icon: IconName; title: string; first?: boolean; children: React.ReactNode; testID?: string }) {
  return (
    <Row first={first} height={58} testID={testID}>
      <TintIcon icon={icon} color={colors.good} alpha={0.16} size={36} iconSize={18} strokeWidth={2.2} />
      <Text style={[type.rowTitle, styles.label]}>{title}</Text>
      <View style={styles.right}>{children}</View>
    </Row>
  );
}

const styles = StyleSheet.create({
  mascot: { alignItems: 'center' },
  // The board's title is 334 down, the mascot 150 and the card 442.
  title: { marginTop: 26, ...unbounded(28, 32, -0.56), color: colors.text, textAlign: 'center' },
  titleSmall: { marginTop: 18 },
  sub: { marginTop: 10, textAlign: 'center' },
  card: { marginTop: 44, paddingHorizontal: 16 },
  cardSmall: { marginTop: 24 },
  label: { flexShrink: 0 },
  right: { flex: 1, minWidth: 0, alignItems: 'flex-end' },
  value: { fontFamily: fonts.manrope700, fontSize: 15, color: colors.muted, fontVariant: ['tabular-nums'], textAlign: 'right' },
  strong: { fontFamily: fonts.manrope800 },
});
