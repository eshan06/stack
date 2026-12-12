/**
 * Supplement result (approved designs 5a and 5b): the Clean score is the headline, as for food,
 * with the line under it saying whether the label names a testing program. Under it, the five
 * safety checks as a list, never a score, each opening its sheet with the lines on this label
 * that decided it and the sources.
 */
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { isPreworkout } from '../../core/catalog';
import { bandFor } from '../../core/gains';
import { labelKey, supplementTitle } from '../../core/supplement';
import { useLeaveResult } from '../../features/result/leave';
import { fadeStop, RESULT_ACTIONS_HEIGHT, RESULT_FADE, ResultActions } from '../../features/stack/AddToStack';
import { StatusIcon } from '../../features/supplement/SafetyParts';
import { useSupplement } from '../../features/supplement/useSupplement';
import { FIND_BETTER } from '../../features/swaps/swapCopy';
import { useAppState } from '../../data/AppState';
import { Card, IconButton } from '../../ui/components';
import { signed } from '../../ui/copy';
import { Icon } from '../../ui/Icon';
import { Mascot } from '../../ui/Mascot';
import { Chevron, PressRow } from '../../ui/parts';
import { bandColor, colors, fonts, layout, pillBox, tint, type } from '../../ui/theme';
import { useLayoutHeight } from '../../ui/useLayoutHeight';
import { Toast, useToast } from '../../ui/Toast';
import { TopScrim } from '../../ui/TopScrim';
import { nav, Redirect } from '../../ui/nav';
import { Text } from '../../ui/Text';

export default function SupplementResult() {
  const insets = useSafeAreaInsets();
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.value = event.contentOffset.y;
  });
  const { key } = useLocalSearchParams<{ key: string }>();
  const result = useSupplement(key);
  const { catalog } = useAppState();
  const leave = useLeaveResult();
  const [toast, showToast] = useToast();
  // The pill grows when large text wraps its label; the page and the toast stay clear of it.
  const [actionsHeight, onActionsLayout] = useLayoutHeight(RESULT_ACTIONS_HEIGHT);
  if (!result) return <Redirect href="/" />;

  const { entry, clean, card, verdict, personal } = result;
  const band = clean ? bandFor(clean.yourScore) : 'caution';
  const color = clean ? bandColor[band] : colors.muted;
  const bottomPad = Math.max(insets.bottom - 4, 16);
  const openCheck = (id: string) => nav.push({ pathname: '/check/[id]', params: { id, key: entry.key } });
  const scoreLabel = !clean
    ? 'No Clean score: this label lists no nutrients or ingredients to score'
    : personal
      ? `Your Clean score ${clean.yourScore} out of 100. Standard score ${clean.score}.`
      : `Clean score ${clean.score} out of 100`;

  return (
    <View style={styles.screen} testID="supplement-result">
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingTop: insets.top + 6, paddingBottom: bottomPad + actionsHeight + 32 }}
        showsVerticalScrollIndicator={false}
      >
        <LinearGradient
          pointerEvents="none"
          colors={[tint(color, 0.2), tint(color, 0.06), tint(colors.background, 0)]}
          locations={[0, 0.55, 1]}
          style={styles.wash}
        />
        <View style={styles.hero}>
          <View style={styles.mascot}>
            <Mascot width={112} face="skeptical" lid={color} />
          </View>
          <Text kind="label" style={type.label}>{personal ? 'YOUR CLEAN SCORE' : 'CLEAN SCORE'}</Text>
          <Text kind="score" style={[type.score, { color }]} testID="clean-score" accessibilityLabel={scoreLabel}>
            {clean ? clean.yourScore : '–'}
          </Text>
          <Text kind="title" style={[type.verdict, styles.verdict]} testID="supplement-verdict">
            {verdict}
          </Text>
          <Text kind="body" style={styles.product} lines={2}>
            {supplementTitle(entry.label)}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => nav.push('/methodology')}
            testID="how-it-works"
            style={({ pressed }) => [
              styles.chip,
              personal ? { backgroundColor: tint(color, 0.16) } : styles.chipNeutral,
              pressed && { opacity: 0.7 },
            ]}
          >
            {personal && clean ? (
              <Text kind="body" style={[styles.chipText, { color }]}>
                Your avoid list {signed(clean.yourScore - clean.score)}
                <Text kind="body" style={{ opacity: 0.6 }}> · </Text>Standard score {clean.score}
              </Text>
            ) : (
              <>
                <Icon name="info" size={15} strokeWidth={2.2} />
                <Text kind="body" style={styles.chipText}>How this score works</Text>
              </>
            )}
          </Pressable>
        </View>

        <View style={styles.body}>
          <View style={styles.checksHead}>
            <Text kind="label" style={type.label}>SAFETY CHECKS</Text>
            <Text kind="body" style={styles.passed} testID="safety-passed">
              {card.passedText}
            </Text>
          </View>
          <View style={styles.segments} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {card.checks.map((c, i) => (
              <View key={c.id} style={[styles.segment, { backgroundColor: i < card.passed ? colors.good : colors.surface2 }]} />
            ))}
          </View>
          <Card style={styles.card}>
            {card.checks.map((c, i) => (
              <PressRow
                key={c.id}
                first={i === 0}
                height={52}
                onPress={() => openCheck(c.id)}
                testID={`check-${c.id}`}
                label={`${c.title}. ${c.summary}`}
              >
                <StatusIcon status={c.status} />
                <View style={styles.rowText}>
                  <Text kind="body" style={type.rowTitle}>{c.title}</Text>
                  <Text kind="body" style={type.secondary}>{c.summary}</Text>
                </View>
                <Chevron />
              </PressRow>
            ))}
          </Card>
          <Text kind="body" style={[type.secondary, styles.note]}>
            {entry.source.id === 'dsld'
              ? `Label data: ${entry.source.name}. ${entry.source.license}.`
              : entry.own
                ? entry.label.code
                  ? 'Label data: the photos you just took, as you checked them.'
                  : 'Label data: the photos you just took. With no barcode, nothing was shared.'
                : 'Label data: a label photo someone checked. Labels change, so check yours.'}
          </Text>
        </View>
      </Animated.ScrollView>

      <TopScrim scrollY={scrollY} height={insets.top + 6 + layout.iconButton + 20} />

      <View style={[styles.topBar, { top: insets.top + 6 }]}>
        <IconButton icon="back" label="Back" strokeWidth={2.2} onPress={leave.back} testID="back" />
      </View>

      <LinearGradient
        pointerEvents="box-none"
        colors={[tint(colors.background, 0), colors.background]}
        locations={[0, fadeStop(0.34, actionsHeight, bottomPad)]}
        style={[styles.footer, { paddingBottom: bottomPad }]}
      >
        <ResultActions
          product={{ code: labelKey(entry.label) ?? '', mode: 'supplement' }}
          name={supplementTitle(entry.label)}
          scores={{ clean: clean?.yourScore ?? null, gains: null }}
          onToast={showToast}
          other={
            isPreworkout(entry.label, catalog.rules)
              ? {
                  label: FIND_BETTER,
                  onPress: () => nav.push({ pathname: '/swaps/[key]', params: { key: entry.key, kind: 'supplement' } }),
                  testID: 'find-swap',
                }
              : { label: 'Scan another', onPress: leave.scanAnother, testID: 'scan-another' }
          }
          onLayout={onActionsLayout}
        />
      </LinearGradient>
      <Toast message={toast} bottom={bottomPad + actionsHeight + 12} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  wash: { position: 'absolute', left: 0, right: 0, top: -200, height: 620 },
  topBar: { position: 'absolute', left: layout.side },
  hero: { alignItems: 'center', paddingHorizontal: layout.side },
  mascot: { marginTop: 14, marginBottom: 12 },
  verdict: { marginTop: 8, textAlign: 'center' },
  product: {
    marginTop: 6,
    textAlign: 'center',
    fontFamily: fonts.manrope700,
    fontSize: 14,
    lineHeight: 19,
    color: colors.text,
  },
  chip: { marginTop: 10, ...pillBox(30, { fontSize: 13 }), paddingHorizontal: 12, borderRadius: 999, flexDirection: 'row', alignItems: 'center', gap: 6 },
  chipNeutral: { paddingLeft: 10, backgroundColor: 'rgba(255,255,255,0.08)' },
  chipText: { fontFamily: fonts.manrope800, fontSize: 13, color: colors.text, fontVariant: ['tabular-nums'] },
  body: { marginTop: 20, paddingHorizontal: layout.side },
  checksHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  passed: { fontFamily: fonts.manrope700, fontSize: 13, color: colors.text, fontVariant: ['tabular-nums'] },
  segments: { marginTop: 8, flexDirection: 'row', gap: 4 },
  segment: { flex: 1, height: 8, borderRadius: 999 },
  card: { marginTop: 12 },
  rowText: { flex: 1, minWidth: 0 },
  note: { marginTop: 14, lineHeight: 19 },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: RESULT_FADE, paddingHorizontal: layout.side },
});
