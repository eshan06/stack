/**
 * Result (approved designs 2a and 2b): the Clean score is the headline, the Gains score sits
 * in the card under it, then what costs points ("The catch") and what is good. With an avoid
 * list on, the headline is the user's own Clean score and a chip shows the standard one.
 * An everyday food's catch and good describe it per 100 g (the rules 1.3 review's mock).
 * Every row opens its explanation.
 */
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams } from 'expo-router';
import { Linking, Pressable, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { isPersonal, type CleanFinding, type CleanResult } from '../../core/clean';
import { proteinFormOf, swapCategoryFor } from '../../core/swaps';
import { useLeaveResult } from '../../features/result/leave';
import { useScoredProduct } from '../../features/result/useProduct';
import { fadeStop, RESULT_ACTIONS_HEIGHT, RESULT_FADE, ResultActions } from '../../features/stack/AddToStack';
import { Toast, useToast } from '../../ui/Toast';
import { FIND_BETTER } from '../../features/swaps/swapCopy';
import { Card, IconButton, TintIcon } from '../../ui/components';
import {
  amount,
  capFlag,
  CLEAN_VERDICT,
  everydayNote,
  everydayNutrients,
  findingLine,
  missingRow,
  GAINS_CHIP,
  gainsLine,
  gapsLine,
  grams,
  isCollagenLed,
  keepTogether,
  MINUS,
  per100,
  perServing,
  productTitle,
  qualityNote,
  signed,
  sourcesTitle,
} from '../../ui/copy';
import { Icon } from '../../ui/Icon';
import { Mascot } from '../../ui/Mascot';
import { Badge, Chevron, Dot, Points, PressRow } from '../../ui/parts';
import { bandColor, colors, fonts, layout, pillBox, tint, type } from '../../ui/theme';
import { useLayoutHeight } from '../../ui/useLayoutHeight';
import { TopScrim } from '../../ui/TopScrim';
import { nav, Redirect } from '../../ui/nav';
import { Text, useAccessibilityText } from '../../ui/Text';

type RowSpec = {
  key: string;
  color: string;
  title: string;
  detail: string;
  points?: string;
  mine?: boolean;
  onPress: () => void;
};

function ResultRow({ row, first }: { row: RowSpec; first: boolean }) {
  return (
    <PressRow
      first={first}
      height={58}
      onPress={row.onPress}
      testID={`row-${row.key}`}
      label={`${row.title}${row.mine ? ', on your avoid list' : ''}. ${row.detail}${row.points ? `. ${row.points.replace(MINUS, 'minus ')} points` : ''}`}
    >
      <Dot color={row.color} />
      <View style={styles.rowText}>
        <View style={styles.rowTitle}>
          <Text kind="body" style={type.rowTitle}>{row.title}</Text>
          {row.mine ? <Badge text="YOUR LIST" /> : null}
        </View>
        <Text kind="body" style={type.secondary}>{keepTogether(row.detail)}</Text>
      </View>
      {row.points ? <Points text={row.points} color={row.color} /> : null}
      <Chevron />
    </PressRow>
  );
}

/**
 * An everyday food's calories, sugar, saturated fat and salt, per 100 g: the medium and high
 * ones for the catch, high first, then what the record lacks, which the score could not count.
 * The good is low sugar and low salt, then fiber and protein when the formula counts them.
 */
function everydayRows(clean: CleanResult, onPress: () => void): { catches: RowSpec[]; goods: RowSpec[] } {
  const e = clean.everyday!;
  const lines = everydayNutrients(e);
  const rank = { high: 0, medium: 1, low: 2 } as const;
  const catches: RowSpec[] = lines
    .flatMap((l) => (l.level === null || l.level === 'low' ? [] : [{ ...l, level: l.level }]))
    .sort((a, b) => rank[a.level] - rank[b.level])
    .map((l) => ({ key: l.key, color: l.level === 'high' ? colors.bad : colors.caution, title: l.title, detail: l.detail, onPress }));
  const missing = missingRow(e);
  if (missing) catches.push({ key: 'missing', color: colors.muted, ...missing, onPress });
  const goods: RowSpec[] = lines
    .filter((l) => l.level === 'low' && (l.key === 'sugarsG' || l.key === 'saltG'))
    .map((l) => ({ key: l.key, color: colors.good, title: l.title, detail: l.detail, onPress }));
  const unit = per100(e.kind);
  if (e.points.fiber > 0) goods.push({ key: 'fiber', color: colors.good, title: 'Fiber', detail: `${grams(e.per100.fiberG)} ${unit}`, onPress });
  if (e.points.proteinCounts && e.points.protein > 0) {
    goods.push({ key: 'protein', color: colors.good, title: 'Protein', detail: `${grams(e.per100.proteinG)} ${unit}`, onPress });
  }
  return { catches, goods };
}

function RowCard({ rows }: { rows: RowSpec[] }) {
  return (
    <Card style={styles.card}>
      {rows.map((row, i) => (
        <ResultRow key={row.key} row={row} first={i === 0} />
      ))}
    </Card>
  );
}

export default function ResultScreen() {
  const insets = useSafeAreaInsets();
  // A scrim fades in behind the status bar and back button once the page scrolls under them.
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.value = event.contentOffset.y;
  });
  const { code } = useLocalSearchParams<{ code: string }>();
  const scored = useScoredProduct(code);
  const leave = useLeaveResult();
  const [toast, showToast] = useToast();
  // The pills grow when large text wraps a label; the page and the toast stay clear of them.
  const [actionsHeight, onActionsLayout] = useLayoutHeight(RESULT_ACTIONS_HEIGHT);
  // At the accessibility sizes the Gains band's chip goes under its line, which keeps the row's width.
  const big = useAccessibilityText();
  if (!scored) return <Redirect href="/" />;

  const { product, source, gains, clean } = scored;
  const personal = isPersonal(clean);
  const color = bandColor[clean.yourBand];
  const gainsColor = bandColor[gains.band];
  const gainsChip = (
    <View style={[styles.gainsChip, big && styles.gainsChipUnder, { backgroundColor: tint(gainsColor, 0.14) }]}>
      <Text kind="body" style={[styles.chipText, { color: gainsColor }]}>{GAINS_CHIP[gains.band]}</Text>
    </View>
  );
  const bottomPad = Math.max(insets.bottom - 4, 16);
  // Bars, powders and shakes with a protein source have swaps; the second pill opens them.
  const swapCategory = proteinFormOf(gains) ? swapCategoryFor(product) : null;
  const openHow = (tab: 'clean' | 'gains') =>
    nav.push({ pathname: '/how/[code]', params: { code: product.code, tab } });
  const openFlag = (f: CleanFinding) =>
    nav.push({ pathname: '/rule/[id]', params: { id: f.rule.id, code: product.code } });
  const find = (id: string) => clean.findings.find((f) => f.rule.id === id);

  const everyday = clean.everyday ? everydayRows(clean, () => openHow('clean')) : null;

  // The catch: an everyday food's nutrition, then what takes points off this user's score,
  // biggest first, then notes.
  const catches: RowSpec[] = everyday ? [...everyday.catches] : [];
  const deducted: RowSpec[] = clean.findings
    .filter((f) => f.status === 'deducts' && f.yourPoints > 0)
    .sort((a, b) => b.yourPoints - a.yourPoints)
    .map((f) => ({
      key: f.rule.id,
      color: f.yourPoints >= 10 ? colors.bad : colors.caution,
      title: f.rule.title,
      detail: findingLine(f, product.category),
      points: signed(-f.yourPoints),
      mine: f.standardPoints === 0,
      onPress: () => openFlag(f),
    }));
  catches.push(...deducted);
  const cap = capFlag(gains);
  if (cap)
    catches.push({
      key: 'G5',
      color: colors.caution,
      title: cap.title,
      detail: cap.detail,
      onPress: () => openHow('gains'),
    });
  for (const f of clean.findings.filter((x) => x.status === 'info')) {
    catches.push({
      key: f.rule.id,
      color: colors.muted,
      title: f.rule.title,
      detail: 'Not counted unless you pick it',
      onPress: () => openFlag(f),
    });
  }

  // The good: the protein, and low sugar and salt; for an everyday food, what is low per 100 g.
  const goods: RowSpec[] = everyday ? everyday.goods : [];
  const main = gains.sources[0];
  if (!everyday) {
    goods.push({
      key: 'protein',
      color: isCollagenLed(gains)
        ? colors.bad
        : gains.quality >= 0.9
          ? colors.good
          : gains.quality >= 0.5
            ? colors.caution
            : colors.bad,
      title: sourcesTitle(gains.sources),
      detail: qualityNote(gains.quality, !!main),
      onPress: () => openHow('gains'),
    });
  }
  const sugar = find('C1');
  const sodium = find('C3');
  const sugarLow = sugar?.level === 'low' && sugar.amount !== undefined;
  const sodiumLow = sodium?.level === 'low' && sodium.amount !== undefined;
  const sugars = sugar?.totalSugars ? 'total sugars' : 'added sugars';
  if (sugarLow && sodiumLow) {
    goods.push({
      key: 'low',
      color: colors.good,
      title: 'Low sugar and salt',
      detail: `${amount(sugar.amount!, 'g')} ${sugars}, ${amount(sodium.amount!, 'mg')} sodium`,
      onPress: () => openHow('clean'),
    });
  } else if (sugarLow) {
    goods.push({
      key: 'low',
      color: colors.good,
      title: sugar.totalSugars ? 'Low sugar' : 'Low added sugars',
      detail: `${amount(sugar.amount!, 'g')} ${perServing(product.category)}`,
      onPress: () => openHow('clean'),
    });
  } else if (sodiumLow) {
    goods.push({
      key: 'low',
      color: colors.good,
      title: 'Low sodium',
      detail: `${amount(sodium.amount!, 'mg')} ${perServing(product.category)}`,
      onPress: () => openHow('clean'),
    });
  }

  const gaps = gapsLine(clean);
  const scoreLabel = personal
    ? `Your Clean score ${clean.yourScore} out of 100. Standard score ${clean.score}.`
    : `Clean score ${clean.score} out of 100`;

  return (
    <View style={styles.screen} testID="result">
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
            <Mascot width={112} face={clean.yourBand === 'bad' ? 'side-eye' : 'default'} lid={color} />
          </View>
          <Text kind="label" style={type.label}>{personal ? 'YOUR CLEAN SCORE' : 'CLEAN SCORE'}</Text>
          <Text kind="score" style={[type.score, { color }]} testID="clean-score" accessibilityLabel={scoreLabel}>
            {clean.yourScore}
          </Text>
          <Text kind="title" style={[type.verdict, styles.verdict]}>{CLEAN_VERDICT[clean.yourBand]}</Text>
          <Text kind="body" style={styles.product} lines={2}>
            {productTitle(product)}
          </Text>
          {personal ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => openHow('clean')}
              testID="standard-score"
              style={({ pressed }) => [
                styles.chip,
                { backgroundColor: tint(color, 0.16) },
                pressed && { opacity: 0.7 },
              ]}
            >
              <Text kind="body" style={[styles.chipText, { color }]}>
                Your avoid list {signed(clean.yourScore - clean.score)}
                <Text kind="body" style={{ opacity: 0.6 }}> · </Text>Standard score {clean.score}
              </Text>
            </Pressable>
          ) : (
            <Pressable
              accessibilityRole="button"
              onPress={() => openHow('clean')}
              testID="how-it-works"
              style={({ pressed }) => [styles.chip, styles.chipNeutral, pressed && { opacity: 0.7 }]}
            >
              <Icon name="info" size={15} strokeWidth={2.2} />
              <Text kind="body" style={styles.chipText}>How this score works</Text>
            </Pressable>
          )}
        </View>

        <View style={styles.body}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Gains score ${gains.score} out of 100. ${gainsLine(gains, product.proteinG, clean.track === 'protein')}`}
            onPress={() => openHow('gains')}
            testID="gains-card"
            style={({ pressed }) => [styles.gainsCard, pressed && { opacity: 0.7 }]}
          >
            <TintIcon icon="dumbbell" color={gainsColor} />
            <View style={styles.rowText}>
              <Text kind="body" style={styles.gainsTitle} testID="gains-score">
                Gains {gains.score}
              </Text>
              <Text kind="body" style={type.secondary}>{gainsLine(gains, product.proteinG, clean.track === 'protein')}</Text>
              {big ? gainsChip : null}
            </View>
            {big ? null : gainsChip}
            <Chevron />
          </Pressable>

          <Text kind="label" style={[type.label, styles.section]}>THE CATCH</Text>
          {catches.length > 0 ? (
            <RowCard rows={catches} />
          ) : (
            <Card style={styles.card}>
              <PressRow first height={58} onPress={() => openHow('clean')}>
                <Dot color={colors.good} />
                <View style={styles.rowText}>
                  <Text kind="body" style={type.rowTitle}>Nothing costs points</Text>
                  <Text kind="body" style={type.secondary}>No flagged nutrients or additives</Text>
                </View>
                <Chevron />
              </PressRow>
            </Card>
          )}

          <Text kind="label" style={[type.label, styles.section]}>THE GOOD</Text>
          {goods.length > 0 ? (
            <RowCard rows={goods} />
          ) : (
            <Card style={styles.card}>
              <PressRow first height={58} onPress={() => openHow('clean')}>
                <Dot color={colors.muted} />
                <View style={styles.rowText}>
                  <Text kind="body" style={type.rowTitle}>Nothing stands out</Text>
                  <Text kind="body" style={type.secondary}>
                    {clean.everyday?.missing.length ? 'Nothing low that is on file, and little fiber' : 'Not low in sugar or salt, and little fiber'}
                  </Text>
                </View>
                <Chevron />
              </PressRow>
            </Card>
          )}

          <View style={styles.notes}>
            {clean.everyday ? <Text kind="body" style={[type.secondary, styles.note]}>{everydayNote(clean.everyday.kind)}</Text> : null}
            {gaps ? <Text kind="body" style={[type.secondary, styles.note]}>{gaps}</Text> : null}
            {source.attribution ? (
              <Pressable
                accessibilityRole="link"
                onPress={() => void Linking.openURL(source.url)}
                style={styles.attribution}
              >
                <Text kind="body" style={[type.secondary, styles.note]}>{source.attribution}</Text>
                <View style={styles.linkRow}>
                  <Text kind="body" style={styles.linkText}>View on {source.name}</Text>
                  <Icon name="external" size={14} color={colors.text} />
                </View>
              </Pressable>
            ) : (
              <Text
                kind="body"
                style={[type.secondary, styles.note]}
                accessibilityRole="link"
                onPress={() => void Linking.openURL(source.url)}
              >
                Product data: {source.name}.
              </Text>
            )}
          </View>
        </View>
      </Animated.ScrollView>

      <TopScrim scrollY={scrollY} height={insets.top + 6 + layout.iconButton + 20} />

      <View style={[styles.topBar, { top: insets.top + 6 }]}>
        <IconButton icon="back" label="Back" strokeWidth={2.2} onPress={leave.back} testID="back" />
      </View>

      <LinearGradient
        pointerEvents="box-none"
        colors={[tint(colors.background, 0), colors.background]}
        locations={[0, fadeStop(0.42, actionsHeight, bottomPad)]}
        style={[styles.footer, { paddingBottom: bottomPad }]}
      >
        <ResultActions
          product={{ code: product.code, mode: 'food' }}
          name={productTitle(product)}
          scores={{ clean: clean.yourScore, gains: gains.score }}
          onToast={showToast}
          other={
            swapCategory
              ? {
                  label: FIND_BETTER,
                  onPress: () => nav.push({ pathname: '/swaps/[key]', params: { key: product.code, kind: 'food' } }),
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
  // Board 2a: mascot 112 wide at top 66, label at 214, product name and chip under the verdict.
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
  chip: {
    marginTop: 12,
    height: 30,
    paddingHorizontal: 12,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  chipNeutral: { paddingLeft: 10, backgroundColor: 'rgba(255,255,255,0.08)' },
  chipText: { fontFamily: fonts.manrope800, fontSize: 13, color: colors.text, fontVariant: ['tabular-nums'] },
  body: { marginTop: 22, paddingHorizontal: layout.side },
  gainsCard: {
    backgroundColor: colors.surface,
    borderRadius: layout.cardRadius,
    paddingVertical: 12,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  gainsTitle: {
    fontFamily: fonts.manrope800,
    fontSize: 16,
    lineHeight: 21,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  gainsChip: { ...pillBox(28, { fontSize: 13 }), paddingHorizontal: 12, borderRadius: 999, justifyContent: 'center' },
  gainsChipUnder: { marginTop: 6, alignSelf: 'flex-start' },
  section: { marginTop: 18 },
  card: { marginTop: 8 },
  rowText: { flex: 1, minWidth: 0 },
  rowTitle: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  notes: { marginTop: 14, gap: 8 },
  note: { lineHeight: 19 },
  attribution: { gap: 6 },
  linkRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  linkText: { fontFamily: fonts.manrope800, fontSize: 13, color: colors.text, textDecorationLine: 'underline' },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: RESULT_FADE, paddingHorizontal: layout.side },
});
