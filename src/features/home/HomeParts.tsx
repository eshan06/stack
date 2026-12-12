/**
 * Home's pieces (approved M6 boards 8 and 8b): the stack score card, led by the score in its
 * band's colour on a band meter, with the mascot answering it and the swap that helps most; the
 * first-run score card; this week's card with the change from last week, the last eight weeks
 * and the week strip; and the count tiles. All still: nothing here animates.
 */
import { LinearGradient } from 'expo-linear-gradient';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import type { Progress } from '../../core/progress';
import type { Average } from '../../core/stack';
import { dayOfMonth, weekdayShort, type Day } from '../../core/weeks';
import { PillLabel, TintIcon } from '../../ui/components';
import type { IconName } from '../../ui/Icon';
import { Mascot } from '../../ui/Mascot';
import { Chevron } from '../../ui/parts';
import { Swatch } from '../../ui/Swatch';
import { colors, fonts, pillBox, tint, type, unbounded } from '../../ui/theme';
import type { StackEntry } from '../../data/logView';
import { scoreColor } from '../stack/parts';
import { formOf, leavesSomeOut, products, ringKind } from '../stack/stackCopy';
import { moodFor, SCORE_FADE, stackCardSpoken, sparkEndsThisWeek, sparkPoints, sparkValues, START_FADE, weekDelta, type DeltaTone, type weekTarget } from './homeModel';
import { Text, useAccessibilityText } from '../../ui/Text';

/** The boards' placeholder grey: the "?" with no score, the sparkline's past weeks. */
const DIM = '#55575D';
const MASCOT_WIDTH = 92;
/** The score cards' padding. */
const CARD_PADDING = 18;

/** The mascot's one-word line: a dark bubble with its tail corner toward the mascot. */
function Bubble({ word, right, top, onLayout }: { word: string; right: number; top: number; onLayout?: (e: LayoutChangeEvent) => void }) {
  return (
    <View pointerEvents="none" style={[styles.bubble, { right, top }]} onLayout={onLayout} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Text kind="body" style={styles.bubbleText}>{word}</Text>
    </View>
  );
}

/**
 * Room for the bubble over the card's "STACK SCORE". At the default size the label sits beside
 * the one-word bubble (the board's 110 stops it short). At the accessibility sizes the word and
 * the label both grow and no longer fit side by side, so the label starts under the bubble as it
 * is drawn.
 */
function useBubbleRoom() {
  const big = useAccessibilityText();
  const [bottom, setBottom] = useState(0);
  return {
    clear: big ? { marginTop: Math.max(0, bottom + 6 - CARD_PADDING) } : null,
    onLayout: (e: LayoutChangeEvent) => setBottom(e.nativeEvent.layout.y + e.nativeEvent.layout.height),
  };
}

/**
 * 0 to 100 in the three bands (under 50, 50 to 79, 80 and up), a marker at the score, and the
 * band edges labelled where they truly fall: 0 and 100 flush with the ends, 50 and 80 centred.
 */
export function BandMeter({ score }: { score: number }) {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={styles.meter}>
        <View style={[styles.meterPart, styles.meterBad]} />
        <View style={[styles.meterPart, styles.meterCaution]} />
        <View style={[styles.meterPart, styles.meterGood]} />
        <View style={[styles.marker, { left: `${score}%`, backgroundColor: scoreColor(score) }]} />
      </View>
      <View style={styles.meterLabels}>
        <Text kind="chart" style={[styles.meterLabel, styles.labelStart]}>0</Text>
        <Text kind="chart" style={[styles.meterLabel, styles.labelMid, { left: '50%' }]}>50</Text>
        <Text kind="chart" style={[styles.meterLabel, styles.labelMid, { left: '80%' }]}>80</Text>
        <Text kind="chart" style={[styles.meterLabel, styles.labelEnd]}>100</Text>
      </View>
    </View>
  );
}

/**
 * The stack score card (board 8b): the score in its band's colour, its line, the meter and the swap.
 * The score, its line and the meter are one button that opens the score pane (board H08); the
 * swap row keeps its own button, so VoiceOver reaches both. Pressing dips the whole card a little.
 */
export function StackCard({
  average,
  size,
  line,
  fix,
  onSwap,
  onOpen,
}: {
  average: Average;
  /** How many products the stack holds; `average` may leave out those with no Clean score. */
  size: number;
  line: string | null;
  fix: StackEntry | null;
  onSwap: () => void;
  /** Opens the score pane; left out where the card is only a picture (the paywall's phone). */
  onOpen?: () => void;
}) {
  const [pressed, setPressed] = useState(false);
  const clean = average.clean;
  const color = clean === null ? colors.good : scoreColor(clean);
  const mood = moodFor(clean);
  const count = leavesSomeOut(average, size) ? `average of ${products(average.n)}` : products(size);
  const big = useAccessibilityText();
  const bubble = useBubbleRoom();
  return (
    <View style={[styles.card, pressed && styles.cardPressed]} testID="stack-card">
      <LinearGradient
        pointerEvents="none"
        colors={[tint(color, SCORE_FADE.alpha), tint(colors.surface, 0)]}
        style={styles.fade}
      />
      <Pressable
        accessibilityRole={onOpen ? 'button' : undefined}
        accessibilityLabel={onOpen ? stackCardSpoken(clean, count, line) : undefined}
        accessibilityHint={onOpen ? 'Opens what makes up your stack score' : undefined}
        accessible={!!onOpen}
        disabled={!onOpen}
        onPress={onOpen}
        onPressIn={() => setPressed(true)}
        onPressOut={() => setPressed(false)}
        testID="open-stack-score"
        style={[styles.open, fix?.swap ? styles.openAboveFix : styles.openToEnd]}
      >
        <Text kind="label" style={[type.label, styles.besideWide, bubble.clear]}>STACK SCORE</Text>
        <View style={[styles.scoreRow, big && styles.wrapRow]}>
          {clean === null ? (
            <Text kind="score" style={[styles.bigScore, { color: DIM }]} testID="stack-no-score">
              ?
            </Text>
          ) : (
            <Text kind="score" style={[styles.bigScore, { color }]} testID="stack-score">
              {clean}
            </Text>
          )}
          <Text kind="body" style={[styles.outOf, big ? styles.shrink : styles.flex]}>/ 100 · {count}</Text>
        </View>
        <Text kind="body" style={[styles.line, styles.beside]}>{clean === null ? 'No Clean score yet.' : line}</Text>
        {clean !== null ? (
          <View style={styles.meterWrap}>
            <BandMeter score={clean} />
          </View>
        ) : null}
      </Pressable>
      {fix?.swap ? (
        <View style={[styles.fix, big && styles.fixStacked]}>
          <View style={[styles.fixMain, big ? styles.top : styles.flex]}>
            <Swatch seed={fix.row.brand ?? fix.code} size="small" form={formOf(fix)} />
            <View style={styles.flex}>
              <Text kind="body" style={styles.fixTitle} lines={1}>
                Swap your {fix.title}
              </Text>
              <Text kind="body" style={styles.fixDetail} lines={1}>
                <Text kind="body" style={{ color: scoreColor(fix.scores?.clean ?? 0), fontFamily: fonts.manrope800 }}>Clean {fix.scores?.clean}</Text>
                {' · '}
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
            <Pressable accessibilityRole="button" onPress={onSwap} testID="fix-first" style={({ pressed }) => [styles.swapButton, pressed && { opacity: 0.85 }]}>
              <Text kind="body" style={styles.swapText}>Swap</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
      <View style={[styles.mascot, { top: 30 }]} pointerEvents="none">
        <Mascot width={MASCOT_WIDTH} face={mood.face} pose={mood.pose} lid={color} />
      </View>
      <Bubble word={mood.word} right={96} top={12} onLayout={bubble.onLayout} />
    </View>
  );
}

/** The score card before anything is in the stack (board 8): no number yet, and the way to start one. */
export function EmptyStackCard({ hasScans, onScan, onPick }: { hasScans: boolean; onScan: () => void; onPick: () => void }) {
  const mood = moodFor(null);
  const bubble = useBubbleRoom();
  return (
    <View style={styles.card} testID="stack-card-empty">
      <LinearGradient
        pointerEvents="none"
        colors={[tint(colors.good, START_FADE.alpha), colors.surface]}
        locations={[0, START_FADE.stop]}
        style={StyleSheet.absoluteFill}
      />
      <Text kind="label" style={[type.label, styles.besideWide, bubble.clear]}>STACK SCORE</Text>
      <View style={[styles.startScoreRow, styles.besideWide]} accessible accessibilityLabel="No stack score yet">
        <Text kind="score" style={styles.question}>?</Text>
        <Text kind="body" style={styles.outOf}>/ 100</Text>
      </View>
      <Text kind="body" style={[styles.line, styles.besideWide]}>Nothing to judge yet.</Text>
      <Text kind="body" style={[type.secondary, styles.startBody, styles.besideWide]}>
        {hasScans ? 'Add what you take from your scans.' : 'Scan what you take.'} I&apos;ll average it into one number.
      </Text>
      {hasScans ? (
        <CardPill label="Pick from your scans" onPress={onPick} testID="pick-from-scans" />
      ) : (
        <CardPill label="Scan your first product" onPress={onScan} testID="scan-first" />
      )}
      <View style={[styles.mascot, { top: 34 }]} pointerEvents="none">
        <Mascot width={MASCOT_WIDTH} face={mood.face} pose={mood.pose} />
      </View>
      <Bubble word={mood.word} right={92} top={14} onLayout={bubble.onLayout} />
    </View>
  );
}

/**
 * The score card's 48 px button, its label a size under the 56 px pill's. Like the pill, it is at
 * least 48 px tall and grows when large text wraps the label, so the whole label always shows.
 */
export function CardPill({ label, onPress, testID, style }: { label: string; onPress: () => void; testID: string; style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} testID={testID} style={({ pressed }) => [styles.cardPill, style, pressed && { opacity: 0.85 }]}>
      <PillLabel label={label} color={colors.ink} textStyle={styles.cardPillText} />
    </Pressable>
  );
}

type WeekDay = { day: Day; average: Average | null; scanned: boolean };

/**
 * This week's card. With a Clean score this week (board 8b): "Clean 77", the change from last
 * week, the products counted and the last eight weeks; before any scan at all (board 8) only
 * "Scan today to start it" over the empty strip. With a weekly target (commit-version board 18),
 * the labels read toward it take that line's place beside THIS WEEK. Opens Progress once
 * anything is scanned.
 */
export function WeekCard({
  progress,
  days,
  today,
  hasScans,
  target,
  label,
  onPress,
}: {
  progress: Progress;
  days: WeekDay[];
  today: Day;
  hasScans: boolean;
  target: ReturnType<typeof weekTarget>;
  label: string;
  onPress: () => void;
}) {
  const week = progress.weeks[progress.weeks.length - 1]?.average ?? null;
  const scanned = days.some((d) => d.scanned);
  const big = useAccessibilityText();
  const spark = sparkValues(progress);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      disabled={!hasScans}
      testID="open-progress"
      style={({ pressed }) => [styles.weekCard, pressed && { opacity: 0.7 }]}
    >
      <View style={[styles.weekHead, big && styles.wrapRow]}>
        <Text kind="label" style={type.label}>THIS WEEK</Text>
        <View style={styles.weekRight}>
          {target ? (
            <Text kind="body" style={[type.secondary, styles.tabular]} testID="week-target">
              <Text kind="body" style={[styles.targetCount, target.reached && styles.targetReached]}>{target.count}</Text> {target.rest}
            </Text>
          ) : hasScans ? null : (
            <Text kind="body" style={type.secondary}>Scan today to start it</Text>
          )}
          {hasScans ? <Chevron /> : null}
        </View>
      </View>
      {hasScans ? (
        <View style={[styles.weekMid, big && styles.weekMidStacked]}>
          <View style={!big && styles.flex}>
            {week && week.clean !== null ? (
              <>
                <Text kind="display" style={[styles.weekScore, { color: scoreColor(week.clean) }]} testID="this-week-score">
                  Clean {week.clean}
                </Text>
                <WeekLine delta={weekDelta(progress)} n={week.n} />
              </>
            ) : (
              <>
                <Text kind="display" style={[styles.weekScore, { color: DIM }]}>Clean ?</Text>
                <Text kind="body" style={[type.secondary, styles.weekSub]}>{scanned ? `No Clean score yet · ${products(week?.n ?? 0)}` : 'Scan today to start it'}</Text>
              </>
            )}
          </View>
          <Sparkline values={spark} highlightLast={sparkEndsThisWeek(progress)} />
        </View>
      ) : null}
      <WeekStrip days={days} today={today} />
    </Pressable>
  );
}

const TONE: Record<DeltaTone, string> = { up: colors.good, down: colors.bad, muted: colors.muted };

function WeekLine({ delta, n }: { delta: { text: string; tone: DeltaTone }; n: number }) {
  return (
    <Text kind="body" style={[type.secondary, styles.weekSub]} testID="week-delta">
      <Text kind="body" style={{ color: TONE[delta.tone], fontFamily: delta.tone === 'muted' ? fonts.manrope600 : fonts.manrope800 }}>{delta.text}</Text>
      {` · ${products(n)}`}
    </Text>
  );
}

const SPARK = { width: 96, height: 34 } as const;

/** The last eight weeks with scans: past weeks in grey, this one (the last point, when it has a Clean score) in its band's colour. */
function Sparkline({ values, highlightLast }: { values: number[]; highlightLast: boolean }) {
  const points = sparkPoints(values, SPARK.width, SPARK.height);
  if (points.length === 0) return null;
  const last = points[points.length - 1];
  return (
    <Svg width={SPARK.width} height={SPARK.height} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Path d={`M${points.map((p) => `${p.x} ${p.y}`).join(' L')}`} fill="none" stroke={DIM} strokeWidth={2} strokeLinejoin="round" />
      {(highlightLast ? points.slice(0, -1) : points).map((p, i) => (
        <Circle key={i} cx={p.x} cy={p.y} r={2.2} fill={DIM} />
      ))}
      {highlightLast ? <Circle cx={last.x} cy={last.y} r={4.5} fill={scoreColor(values[values.length - 1])} /> : null}
    </Svg>
  );
}

/**
 * Sunday to Saturday. A day with a Clean average is filled and ringed in its band's colour; a day
 * scanned with no Clean score gets a grey ring; a day with no scans is dashed, today in sage.
 */
export function WeekStrip({ days, today }: { days: WeekDay[]; today: Day }) {
  return (
    <View style={styles.strip}>
      {days.map(({ day, average, scanned }) => {
        const isToday = day === today;
        const kind = ringKind(average, scanned);
        const color = scoreColor(average?.clean ?? 0);
        return (
          <View key={day} style={styles.dayCell}>
            <Text kind="chart" style={[styles.dayName, isToday && styles.dayNameToday]}>{weekdayShort(day)}</Text>
            <View
              style={[
                styles.ring,
                kind === 'scored'
                  ? { borderWidth: 2.5, borderColor: color, backgroundColor: tint(color, 0.18) }
                  : kind === 'unscored'
                    ? styles.ringUnscored
                    : [styles.ringEmpty, isToday && styles.ringToday],
              ]}
            >
              <Text kind="chart" style={styles.dayNumber}>{dayOfMonth(day)}</Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

/** A count with its tinted accent icon: Scans, Swaps, Weeks. */
export function Tile({ icon, color, value, label }: { icon: IconName; color: string; value: number; label: string }) {
  return (
    <View style={styles.tile} accessible accessibilityLabel={`${value} ${label}`}>
      <TintIcon icon={icon} color={color} alpha={0.16} size={30} iconSize={16} strokeWidth={2.2} />
      <View style={styles.flex}>
        <Text kind="title" style={styles.tileValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
          {value}
        </Text>
        <Text kind="body" style={styles.tileLabel} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
          {label}
        </Text>
      </View>
    </View>
  );
}

export function Tiles({ children }: { children: ReactNode }) {
  // Three across leave each count too narrow at the accessibility sizes: there they stack.
  return <View style={useAccessibilityText() ? styles.tilesStacked : styles.tiles}>{children}</View>;
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  card: { padding: CARD_PADDING, borderRadius: 24, backgroundColor: colors.surface, overflow: 'hidden' },
  // A light press, not a jump: the card settles 1.5% smaller while a finger is on it.
  cardPressed: { transform: [{ scale: 0.985 }] },
  // The button reaches the card's edges, so the whole score area (the mascot's corner too) takes the tap.
  open: { marginHorizontal: -CARD_PADDING, marginTop: -CARD_PADDING, paddingHorizontal: CARD_PADDING, paddingTop: CARD_PADDING },
  openAboveFix: { paddingBottom: 14 },
  openToEnd: { marginBottom: -CARD_PADDING, paddingBottom: CARD_PADDING },
  fade: { position: 'absolute', left: 0, right: 0, top: 0, height: SCORE_FADE.height },
  // Text beside the mascot stops short of it: the board's 110 for the first-run text, and 84 for
  // the score and its line, which the board lets run closer; that still clears the tilted lid.
  besideWide: { paddingRight: 110 },
  beside: { paddingRight: 84 },
  // Unbounded at its natural line height, so the "/ 100" beside it sits on the same baseline on
  // iOS; the negative margins take the box back to the board's line-height 1.
  scoreRow: { marginTop: 8 - 7, marginBottom: -7, paddingRight: 84, flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  bigScore: { ...unbounded(60, 74, -2.4), fontVariant: ['tabular-nums'] },
  startScoreRow: { marginTop: 8 - 6, marginBottom: -6, flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  question: { ...unbounded(52, 64, -2.08), color: DIM },
  outOf: { fontFamily: fonts.manrope700, fontSize: 13, color: colors.muted, fontVariant: ['tabular-nums'] },
  line: { marginTop: 8, fontFamily: fonts.manrope700, fontSize: 15, lineHeight: 20, color: colors.text },
  startBody: { marginTop: 4, lineHeight: 19 },
  meterWrap: { marginTop: 14 },
  meter: { height: 6, flexDirection: 'row', gap: 3 },
  meterPart: { height: 6 },
  meterBad: { flex: 50, borderTopLeftRadius: 999, borderBottomLeftRadius: 999, backgroundColor: tint(colors.bad, 0.55) },
  meterCaution: { flex: 30, backgroundColor: tint(colors.caution, 0.55) },
  meterGood: { flex: 20, borderTopRightRadius: 999, borderBottomRightRadius: 999, backgroundColor: tint(colors.good, 0.55) },
  // 14 px dot with a 3 px ring in the card's colour, centred on the score.
  marker: { position: 'absolute', top: -7, width: 20, height: 20, marginLeft: -10, borderRadius: 999, borderWidth: 3, borderColor: colors.surface },
  meterLabels: { marginTop: 6, height: 14 },
  meterLabel: { position: 'absolute', top: 0, fontFamily: fonts.manrope600, fontSize: 11, lineHeight: 14, color: colors.muted, fontVariant: ['tabular-nums'] },
  labelStart: { left: 0 },
  labelMid: { width: 40, marginLeft: -20, textAlign: 'center' },
  labelEnd: { right: 0 },
  wrapRow: { flexWrap: 'wrap' },
  shrink: { flexShrink: 1 },
  fix: { paddingTop: 14, borderTopWidth: 1, borderTopColor: colors.line, flexDirection: 'row', alignItems: 'center', gap: 12 },
  fixMain: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  // At the accessibility sizes the swap's lines wrap beside the swatch, and its button goes under
  // them on the right.
  fixStacked: { flexDirection: 'column', alignItems: 'stretch' },
  top: { alignItems: 'flex-start' },
  fixButtonRow: { alignItems: 'flex-end' },
  fixTitle: { fontFamily: fonts.manrope800, fontSize: 14, lineHeight: 19, color: colors.text },
  fixDetail: { fontFamily: fonts.manrope600, fontSize: 12, lineHeight: 17, color: colors.muted, fontVariant: ['tabular-nums'] },
  gain: { color: colors.good, fontFamily: fonts.manrope800 },
  swapButton: { ...pillBox(32, { fontSize: 13 }), paddingHorizontal: 14, borderRadius: 999, backgroundColor: colors.text, justifyContent: 'center' },
  swapText: { fontFamily: fonts.manrope800, fontSize: 13, color: colors.ink },
  mascot: { position: 'absolute', right: 16 },
  bubble: {
    position: 'absolute',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
    borderBottomRightRadius: 4,
    borderBottomLeftRadius: 12,
    backgroundColor: colors.surface2,
  },
  bubbleText: { fontFamily: fonts.manrope800, fontSize: 13, lineHeight: 18, color: colors.text },
  cardPill: { marginTop: 16, minHeight: 48, borderRadius: 999, paddingHorizontal: 24, paddingVertical: 10, backgroundColor: colors.text, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  cardPillText: { fontFamily: fonts.manrope800, fontSize: 15 },
  weekCard: { paddingVertical: 14, paddingHorizontal: 16, borderRadius: 24, backgroundColor: colors.surface },
  weekHead: { minHeight: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  weekRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  tabular: { fontVariant: ['tabular-nums'] },
  targetCount: { fontFamily: fonts.manrope800, color: colors.text },
  targetReached: { color: colors.good },
  // At the accessibility sizes the sparkline goes under the week's score instead of beside it.
  weekMidStacked: { flexDirection: 'column', alignItems: 'flex-start' },
  weekMid: { marginTop: 6, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  weekScore: { ...unbounded(26, 32, -0.78), fontVariant: ['tabular-nums'] },
  weekSub: { marginTop: 4, fontVariant: ['tabular-nums'] },
  strip: { marginTop: 14, flexDirection: 'row', justifyContent: 'space-between' },
  dayCell: { width: 40, alignItems: 'center', gap: 6 },
  dayName: { fontFamily: fonts.manrope700, fontSize: 12, lineHeight: 16, color: colors.muted },
  dayNameToday: { fontFamily: fonts.manrope800, color: colors.text },
  ring: { width: 36, height: 36, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  ringUnscored: { borderWidth: 2, borderColor: colors.muted },
  ringEmpty: { borderWidth: 2, borderStyle: 'dashed', borderColor: colors.line },
  ringToday: { borderColor: colors.good },
  dayNumber: { fontFamily: fonts.manrope800, fontSize: 14, color: colors.text, fontVariant: ['tabular-nums'] },
  tiles: { flexDirection: 'row', gap: 10 },
  tilesStacked: { gap: 10 },
  tile: { flex: 1, minWidth: 0, borderRadius: 18, paddingVertical: 12, paddingHorizontal: 14, backgroundColor: colors.surface, flexDirection: 'row', alignItems: 'center', gap: 10 },
  tileValue: { ...unbounded(18, 22, -0.36), color: colors.text, fontVariant: ['tabular-nums'] },
  tileLabel: { marginTop: 2, fontFamily: fonts.manrope700, fontSize: 12, lineHeight: 16, color: colors.muted },
});
