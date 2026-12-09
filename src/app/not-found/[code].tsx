/**
 * Not found yet (approved designs M2 3 and M3 2). The same layout explains the rarer outcomes:
 * a record without protein and calories, numbers that cannot both be right, and a record
 * without the label lines its score needs. In Supplement mode it offers to read the label from
 * two photos instead of the tips. Failed lookups (offline, down, busy) stay on Scan instead.
 */
import { useLocalSearchParams } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatBarcode, normalizeBarcode } from '../../core/barcode';
import type { FoodKind } from '../../core/product';
import { useAccount } from '../../data/account/Account';
import { readKind, readMissing, type Missing } from '../../features/scan/missing';
import { keepTogether, missingList, per100 } from '../../ui/copy';
import { Card, IconButton, PillButton, Row, RowText, SectionLabel, TintIcon } from '../../ui/components';
import type { IconName } from '../../ui/Icon';
import { Mascot } from '../../ui/Mascot';
import { colors, fonts, layout, type } from '../../ui/theme';
import { nav } from '../../ui/nav';
import { Text, useAccessibilityText } from '../../ui/Text';

export type MissReason = 'not-found' | 'incomplete' | 'unscorable' | 'missing-data';

const TIPS: { icon: IconName; title: string; detail: string }[] = [
  { icon: 'box', title: 'Scanned the box?', detail: 'Multipacks often carry their own code. Try a single bar.' },
  { icon: 'digits', title: 'Check the number', detail: "If it doesn't match the pack, scan again." },
];

// `shared`: the line promises sharing, which only a signed-in person's checked label is.
const PHOTO_STEPS = [
  { title: 'The facts panel', detail: 'Supplement Facts or Nutrition Facts', shared: false },
  { title: 'The ingredient list', detail: 'Usually right beside the panel', shared: false },
  { title: 'You check what I read', detail: 'Others see it once a second photo matches', shared: true },
];

function messageFor(
  why: MissReason,
  source: string | undefined,
  supplement: boolean,
  missing: Missing,
  kind: FoodKind,
): { title: string; body: string; tips: boolean } {
  if (supplement) {
    return why === 'incomplete'
      ? {
          title: "Can't check this one yet.",
          body: `${source ?? 'The database'} has this barcode, but not its facts panel. Show me the label and I'll read it.`,
          tips: false,
        }
      : {
          title: 'Never seen this one.',
          body: "It isn't in NIH's label database yet. Show me the label and I'll read it.",
          tips: false,
        };
  }
  switch (why) {
    case 'incomplete':
      return {
        title: "Can't score this one yet.",
        body: `${source ?? 'The database'} has this barcode, but not its protein and calories per serving yet.`,
        tips: false,
      };
    case 'unscorable':
      return {
        title: "These numbers don't add up.",
        body: "The protein and calories on file can't both be right, so I won't score it.",
        tips: false,
      };
    case 'missing-data':
      return {
        title: 'Not enough label data.',
        body: `${source ?? 'The database'} has this barcode, but not its ${missing === 'label' ? 'sugar, fat, sodium or ingredients' : `${missingList(missing)} ${per100(kind)}`}, so I won't guess a score.`,
        tips: false,
      };
    default:
      return {
        title: 'Never seen this one.',
        body: "This barcode isn't in USDA, NIH or Open Food Facts yet, so I can't score it.",
        tips: true,
      };
  }
}

export default function NotFoundScreen() {
  const insets = useSafeAreaInsets();
  const { code, why, source, mode, missing, kind } = useLocalSearchParams<{
    code: string;
    why?: MissReason;
    source?: string;
    mode?: string;
    missing?: string;
    kind?: string;
  }>();
  const barcode = normalizeBarcode(code);
  const supplement = mode === 'supplement';
  const signedIn = useAccount().status === 'signed-in';
  const message = messageFor(why ?? 'not-found', source, supplement, readMissing(missing), readKind(kind));
  // A barcode reads as one number: at the accessibility sizes it shrinks to fit its line.
  const big = useAccessibilityText();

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
          <IconButton icon="back" label="Back to scanner" strokeWidth={2.2} onPress={() => nav.back()} />
        </View>
        {/* Mockup: mascot 112 wide at top 66, overlapping the top bar row. */}
        <View style={styles.mascot}>
          <Mascot width={112} face="skeptical" />
        </View>

        <View style={styles.copy}>
          <Text kind="title" style={[type.screenTitle, styles.center]} accessibilityRole="header" lineBreakStrategyIOS="push-out">
            {message.title}
          </Text>
          <Text kind="body" style={[type.body, styles.center, styles.lede]} lineBreakStrategyIOS="push-out" accessibilityLabel={message.body}>
            {keepTogether(message.body)}
          </Text>
        </View>

        {barcode ? (
          <Card style={styles.codeCard}>
            <Row first height={64}>
              <TintIcon icon="barcode" color={colors.muted} alpha={0.12} size={36} iconSize={18} strokeWidth={2} />
              <View style={styles.codeText}>
                <Text kind="body" style={styles.code} numberOfLines={big ? 1 : undefined} adjustsFontSizeToFit={big}>
                  {formatBarcode(barcode)}
                </Text>
                <Text kind="body" style={type.secondary}>{barcode.format}, just scanned</Text>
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

        {supplement ? (
          <>
            <SectionLabel style={styles.tipsLabel}>Two photos, one check</SectionLabel>
            <Card style={styles.tips}>
              {PHOTO_STEPS.map((step, i) => (
                <Row key={step.title} first={i === 0} height={58}>
                  <View style={styles.stepNum}>
                    <Text kind="chart" style={styles.stepNumText}>{i + 1}</Text>
                  </View>
                  <RowText title={step.title} detail={step.shared && !signedIn ? undefined : step.detail} />
                </Row>
              ))}
            </Card>
          </>
        ) : null}

        <View style={styles.spacer} />
        {supplement ? (
          <>
            <PillButton
              label="Snap the label"
              icon="camera"
              onPress={() => nav.push({ pathname: '/label/capture', params: barcode ? { code: barcode.code } : {} })}
              testID="snap-the-label"
            />
            <Pressable accessibilityRole="button" onPress={() => nav.back()} style={styles.textButton} testID="scan-something-else">
              <Text kind="body" style={styles.textButtonText}>Scan something else</Text>
            </Pressable>
          </>
        ) : (
          <PillButton label="Scan something else" onPress={() => nav.back()} testID="scan-something-else" />
        )}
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
  stepNum: { width: 28, height: 28, borderRadius: 999, backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' },
  stepNumText: { fontFamily: fonts.manrope800, fontSize: 13, color: colors.text, fontVariant: ['tabular-nums'] },
  textButton: { marginTop: 8, alignSelf: 'center', paddingHorizontal: 16, paddingVertical: 8 },
  textButtonText: { fontFamily: fonts.manrope700, fontSize: 15, lineHeight: 24, color: colors.text },
});
