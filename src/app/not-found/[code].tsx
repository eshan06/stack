/**
 * Approved design 3, Not found yet (milestone 1: no label-photo option; it arrives in M3).
 * The same layout also explains the rarer outcomes: a record without protein and calories,
 * numbers that cannot be right, and a lookup that could not reach Open Food Facts.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatBarcode, normalizeBarcode } from '../../core/barcode';
import { getLastLookup } from '../../data/lastLookup';
import type { LookupOutcome } from '../../data/offClient';
import { Card, IconButton, PillButton, Row, RowText, SectionLabel, TintIcon } from '../../ui/components';
import type { IconName } from '../../ui/Icon';
import { Mascot } from '../../ui/Mascot';
import { colors, fonts, layout, type } from '../../ui/theme';

const TIPS: { icon: IconName; title: string; detail: string }[] = [
  { icon: 'box', title: 'Scanned the box?', detail: 'Multipacks often carry their own code. Try a single bar.' },
  { icon: 'digits', title: 'Check the number', detail: "If it doesn't match the pack, scan again." },
];

function messageFor(outcome: LookupOutcome | undefined): { title: string; body: string; tips: boolean } {
  switch (outcome?.kind) {
    case 'incomplete':
      return {
        title: "Can't score this one yet.",
        body: 'Open Food Facts has this barcode, but not its protein and calories per serving yet.',
        tips: false,
      };
    case 'unscorable':
      return {
        title: "These numbers don't add up.",
        body: "The protein and calories on file can't both be right, so I won't score it.",
        tips: false,
      };
    case 'error':
      return outcome.reason === 'rate-limited'
        ? {
            title: 'Easy. One at a time.',
            body: 'Open Food Facts takes 15 lookups a minute. Give it a moment, then scan again.',
            tips: false,
          }
        : {
            title: "Can't reach Open Food Facts.",
            body: 'Check your connection, then scan again.',
            tips: false,
          };
    default:
      return {
        title: 'Never seen this one.',
        body: "This barcode isn't in Open Food Facts yet, so I can't score it.",
        tips: true,
      };
  }
}

export default function NotFoundScreen() {
  const insets = useSafeAreaInsets();
  const { code } = useLocalSearchParams<{ code: string }>();
  const lookup = getLastLookup(code);
  const barcode = lookup?.barcode ?? normalizeBarcode(code);
  const message = messageFor(lookup?.outcome);

  return (
    <View style={styles.screen} testID="not-found">
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + 6, paddingBottom: Math.max(insets.bottom - 4, 16) },
        ]}
        bounces={false}
      >
        <View style={styles.topBar}>
          <IconButton icon="back" label="Back to scanner" strokeWidth={2.2} onPress={() => router.back()} />
        </View>
        {/* Mockup: mascot 112 wide at top 66, overlapping the top bar row. */}
        <View style={styles.mascot}>
          <Mascot width={112} face="skeptical" />
        </View>

        <View style={styles.copy}>
          <Text style={[type.screenTitle, styles.center]} accessibilityRole="header">
            {message.title}
          </Text>
          <Text style={[type.body, styles.center, styles.lede]}>{message.body}</Text>
        </View>

        {barcode ? (
          <Card style={styles.codeCard}>
            <Row first height={64}>
              <TintIcon icon="barcode" color={colors.muted} alpha={0.12} size={36} iconSize={18} strokeWidth={2} />
              <View style={styles.codeText}>
                <Text style={styles.code}>{formatBarcode(barcode)}</Text>
                <Text style={type.secondary}>{barcode.format}, just scanned</Text>
              </View>
            </Row>
          </Card>
        ) : null}

        {message.tips ? (
          <>
            <SectionLabel style={styles.tipsLabel}>Worth a try</SectionLabel>
            <Card style={styles.tips}>
              {TIPS.map((tip, i) => (
                <Row key={tip.title} first={i === 0} height={66}>
                  <TintIcon icon={tip.icon} color={colors.muted} alpha={0.12} size={36} iconSize={18} strokeWidth={2} />
                  <RowText title={tip.title} detail={tip.detail} />
                </Row>
              ))}
            </Card>
          </>
        ) : null}

        <View style={styles.spacer} />
        <PillButton label="Scan something else" onPress={() => router.back()} testID="scan-something-else" />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { flexGrow: 1, paddingHorizontal: layout.side },
  topBar: { height: layout.iconButton, flexDirection: 'row' },
  mascot: { marginTop: -30, alignItems: 'center' },
  copy: { marginTop: 52, paddingHorizontal: 8, alignItems: 'center' },
  center: { textAlign: 'center' },
  // Narrower than the column so two-line messages break evenly, as in the mockup.
  lede: { marginTop: 10, maxWidth: 300 },
  codeCard: { marginTop: 54 },
  codeText: { flex: 1, minWidth: 0 },
  code: {
    fontFamily: fonts.manrope800,
    fontSize: 16,
    lineHeight: 22,
    letterSpacing: 0.64,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  tipsLabel: { marginTop: 28 },
  tips: { marginTop: 8 },
  spacer: { flexGrow: 1, minHeight: 24 },
});
