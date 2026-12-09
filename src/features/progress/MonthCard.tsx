/**
 * Progress opened from a monthly check-in (approved M7 boards 3a and 3b): "Your stack, a month
 * on." with the stack score as the 4 weeks began and as they ended, what moved it, and the swap
 * that helps most now. A month with no scans says so plainly and offers a scan, never as a
 * failure. Every number rates products or counts scans; none rates the person. All still.
 */
import { LinearGradient } from 'expo-linear-gradient';
import { Pressable, StyleSheet, View } from 'react-native';

import { CHECKIN_TITLE, checkinLine, checkinRange, monthChange, type CheckinMonth, type MovedProduct } from '../../core/checkin';
import { productKey } from '../../core/stack';
import { shortDate } from '../../core/weeks';
import { Icon } from '../../ui/Icon';
import { Mascot } from '../../ui/Mascot';
import { Swatch } from '../../ui/Swatch';
import { colors, fonts, layout, pillBox, tint, type, unbounded } from '../../ui/theme';
import type { LogView, StackEntry } from '../../data/logView';
import { CardPill } from '../home/HomeParts';
import { SCORE_FADE } from '../home/homeModel';
import { Score, scoreColor } from '../stack/parts';
import { formOf } from '../stack/stackCopy';
import { Text, useAccessibilityText } from '../../ui/Text';

const ARROW = '#6E7076';
const SOFT = '#D9D8D4';
/** U+2212, the minus sign the boards use for a fall. */
const MINUS = '−';

function Chip({ change, isNew }: { change: number | null; isNew: boolean }) {
  if (change === null || change === 0) {
    const word = isNew ? 'New' : 'Held';
    return (
      <View style={[styles.chip, styles.chipFlat]}>
        <Text kind="body" style={[styles.chipText, styles.chipFlatText]} testID="month-chip">
          {word}
        </Text>
      </View>
    );
  }
  const color = change > 0 ? colors.good : colors.bad;
  return (
    <View style={[styles.chip, { backgroundColor: tint(color, 0.16) }]}>
      <Text kind="body" style={[styles.chipText, { color }]} testID="month-chip">{`${change > 0 ? '+' : MINUS}${Math.abs(change)}`}</Text>
    </View>
  );
}

function MovedRow({ moved, log }: { moved: MovedProduct; log: LogView }) {
  const product = log.products.get(productKey(moved));
  const title = product?.title ?? log.titleFor(moved) ?? moved.code;
  const clean = product ? (product.scores?.clean ?? null) : (log.scoreOf(moved)?.clean ?? null);
  const verb = moved.action === 'remove' ? 'Out of your stack' : 'Into your stack';
  return (
    <View
      style={styles.movedRow}
      accessible
      accessibilityLabel={`${title}. ${verb}, ${shortDate(moved.day)}${clean !== null ? `. Clean ${clean}` : ''}`}
      testID={`moved-${moved.code}`}
    >
      <Swatch seed={product?.row.brand ?? moved.code} size="mini" form={product ? formOf(product) : 'wrapper'} />
      <View style={styles.flex}>
        <Text kind="body" style={styles.movedTitle} lines={1}>
          {title}
        </Text>
        <Text kind="body" style={styles.movedSub}>
          {verb}, {shortDate(moved.day)}
        </Text>
      </View>
      {clean !== null ? (
        <View style={styles.movedScore}>
          <Text kind="label" style={styles.movedLabel}>CLEAN</Text>
          <Score value={clean} size={17} />
        </View>
      ) : null}
    </View>
  );
}

/** The month card: the title, the 4 weeks, the score then and now, and what moved it. */
export function MonthCard({ month, log, onScan, onPick }: { month: CheckinMonth; log: LogView; onScan: () => void; onPick: () => void }) {
  const { before, after, scans, moved } = month;
  const change = monthChange(month);
  const color = after.clean === null ? colors.good : scoreColor(after.clean);
  const quiet = scans === 0;
  const line = checkinLine(month);
  // At the accessibility sizes the mascot sits above the title, which keeps its two lines whole, and
  // the change chip goes under the two scores when they leave it no room.
  const big = useAccessibilityText();
  const spoken =
    after.clean === null
      ? 'No stack score yet'
      : change === null
        ? `Stack score ${after.clean}, new this month`
        : change === 0
          ? `Stack score held at ${after.clean}`
          : `Stack score ${before.clean} to ${after.clean}, ${change > 0 ? 'up' : 'down'} ${Math.abs(change)}`;
  const action =
    after.clean === null && scans > 0 ? (
      <CardPill label="Pick from your scans" onPress={onPick} testID="month-pick" style={styles.pill} />
    ) : quiet ? (
      <CardPill label="Scan what you take" onPress={onScan} testID="month-scan" style={styles.pill} />
    ) : null;
  return (
    <View style={[styles.card, moved.length > 0 && !action && styles.cardWithRows]} testID="month-card">
      <LinearGradient pointerEvents="none" colors={[tint(color, SCORE_FADE.alpha), tint(colors.surface, 0)]} style={styles.fade} />
      <View style={big ? styles.mascotAbove : styles.mascot} pointerEvents="none">
        <Mascot width={70} face={quiet || after.clean === null ? 'flat' : 'skeptical'} pose="tilt" lid={color} />
      </View>
      <Text kind="title" style={[styles.title, big && styles.titleFull]} accessibilityRole="header">
        {/* Two even lines, as the design balanced them: "Your stack," then "a month on." */}
        {CHECKIN_TITLE.replace(', ', ',\n')}
      </Text>
      <Text kind="body" style={styles.range} testID="month-range">
        {checkinRange(month)}
      </Text>
      {after.clean !== null ? (
        <View style={[styles.numbers, big && styles.wrapRow]} accessible accessibilityLabel={spoken} testID="month-score">
          {change !== null && change !== 0 && before.clean !== null ? (
            <>
              <Text kind="score" style={[styles.number, { color: scoreColor(before.clean) }]}>{before.clean}</Text>
              <View style={styles.arrow}>
                <Icon name="arrow" size={24} color={ARROW} strokeWidth={2.6} />
              </View>
            </>
          ) : null}
          <Text kind="score" style={[styles.number, { color }]} testID="month-after">
            {after.clean}
          </Text>
          <View style={styles.chipWrap}>
            <Chip change={change} isNew={before.clean === null} />
          </View>
        </View>
      ) : null}
      <Text kind="body" style={[type.secondary, styles.line]} testID="month-line">
        {line}
      </Text>
      {action}
      {moved.length > 0 ? (
        <>
          <Text kind="label" style={[type.label, styles.movedHead]}>WHAT MOVED IT</Text>
          {moved.map((m) => (
            <MovedRow key={`${m.action}-${productKey(m)}`} moved={m} log={log} />
          ))}
        </>
      ) : null}
    </View>
  );
}

/** "Fix this first": the swap that does the most for the stack now, as on Home. */
export function FixCard({ fix, onSwap }: { fix: StackEntry; onSwap: () => void }) {
  // At the accessibility sizes the Swap button goes under the product, as on Home.
  const big = useAccessibilityText();
  if (!fix.swap) return null;
  const clean = fix.scores?.clean ?? null;
  return (
    <View style={[styles.fixCard, big && styles.fixStacked]} testID="month-fix">
      <View style={[styles.fixMain, big ? styles.top : styles.flex]}>
        <Swatch seed={fix.row.brand ?? fix.code} size="small" form={formOf(fix)} />
        <View style={styles.flex}>
          <Text kind="label" style={[type.label, styles.fixLabel]}>FIX THIS FIRST</Text>
          <Text kind="body" style={styles.fixTitle} lines={1}>
            Swap your {fix.title}
          </Text>
          <Text kind="body" style={styles.fixDetail} lines={1}>
            {clean !== null ? <Text kind="body" style={{ color: scoreColor(clean), fontFamily: fonts.manrope800 }}>Clean {clean}</Text> : null}
            {clean !== null ? ' · ' : ''}
            {fix.swap.gain > 0 ? (
              <>
                <Text kind="body" style={styles.gain}>+{fix.swap.gain}</Text> to your score
              </>
            ) : (
              'a cleaner pick'
            )}
          </Text>
        </View>
      </View>
      <View style={big && styles.fixButtonRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Swap your ${fix.title}`}
          onPress={onSwap}
          testID="month-swap"
          style={({ pressed }) => [styles.swapButton, pressed && { opacity: 0.85 }]}
        >
          <Text kind="body" style={styles.swapText}>Swap</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  card: {
    padding: 16,
    borderRadius: 24,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  cardWithRows: { paddingBottom: 4 },
  fade: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    height: SCORE_FADE.height,
  },
  mascot: { position: 'absolute', right: 12, top: 10 },
  mascotAbove: { alignSelf: 'flex-end', marginBottom: 4 },
  title: {
    ...unbounded(22, 26, -0.44),
    marginTop: 2,
    paddingRight: 88,
    color: colors.text,
  },
  titleFull: { paddingRight: 0 },
  range: {
    marginTop: 6,
    fontFamily: fonts.manrope800,
    fontSize: 14,
    lineHeight: 19,
    color: SOFT,
    fontVariant: ['tabular-nums'],
  },
  numbers: { marginTop: 14, flexDirection: 'row', alignItems: 'center' },
  wrapRow: { flexWrap: 'wrap', rowGap: 8 },
  number: { ...unbounded(40, 42, -1.6), fontVariant: ['tabular-nums'] },
  arrow: { marginHorizontal: 8 },
  chipWrap: { marginLeft: 12 },
  chip: {
    ...pillBox(28, { fontSize: 14 }),
    paddingHorizontal: 10,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipFlat: { backgroundColor: 'rgba(255,255,255,0.08)' },
  chipText: {
    fontFamily: fonts.manrope800,
    fontSize: 14,
    fontVariant: ['tabular-nums'],
  },
  chipFlatText: { fontSize: 13, color: SOFT },
  line: { marginTop: 8, lineHeight: 19, fontVariant: ['tabular-nums'] },
  pill: { marginTop: 14 },
  movedHead: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  movedRow: {
    minHeight: 56,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  movedTitle: {
    fontFamily: fonts.manrope800,
    fontSize: 14,
    lineHeight: 19,
    color: colors.text,
  },
  movedSub: {
    fontFamily: fonts.manrope600,
    fontSize: 12,
    lineHeight: 17,
    color: colors.muted,
    fontVariant: ['tabular-nums'],
  },
  movedScore: { alignItems: 'flex-end', gap: 1 },
  movedLabel: {
    fontFamily: fonts.manrope800,
    fontSize: 11,
    letterSpacing: 0.66,
    color: colors.muted,
  },
  fixCard: {
    marginTop: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: layout.cardRadius,
    backgroundColor: colors.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  fixStacked: { flexDirection: 'column', alignItems: 'stretch' },
  fixMain: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  top: { alignItems: 'flex-start' },
  fixButtonRow: { alignItems: 'flex-end' },
  fixLabel: { fontSize: 11, lineHeight: 15 },
  fixTitle: {
    marginTop: 3,
    fontFamily: fonts.manrope800,
    fontSize: 14,
    lineHeight: 19,
    color: colors.text,
  },
  fixDetail: {
    fontFamily: fonts.manrope600,
    fontSize: 12,
    lineHeight: 17,
    color: colors.muted,
    fontVariant: ['tabular-nums'],
  },
  gain: { color: colors.good, fontFamily: fonts.manrope800 },
  swapButton: {
    ...pillBox(32, { fontSize: 13 }),
    paddingHorizontal: 14,
    borderRadius: 999,
    backgroundColor: colors.text,
    justifyContent: 'center',
  },
  swapText: { fontFamily: fonts.manrope800, fontSize: 13, color: colors.ink },
});
