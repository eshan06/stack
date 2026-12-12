/**
 * Progress (approved boards 2a to 2d), opened from Home's week strip: this week and the stack
 * as two numbers, the change from last week when both weeks are full, the chart with a
 * Clean/Gains switch and a 12 weeks/All range, then every week, newest first, each opening the
 * products it averaged. Every number names what it averages; none is a health score.
 *
 * Opened from a monthly check-in (`?checkin=<its Sunday>`, approved M7 boards 3a and 3b), the two
 * numbers give way to the month's card and the swap that helps most now, and the chart shades the
 * check-in's 4 weeks.
 */
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { checkinMonth, monthChange, parseCheckinDay } from '../core/checkin';
import { chartWeeks, countFor, ticksFor, valueFor, weekChange, type ChartRange, type WeekPoint } from '../core/progress';
import { methodVersion, type ScoreKind } from '../core/rules';
import { addDays, shortDate, weekRange } from '../core/weeks';
import { TintIcon } from '../ui/components';
import { Icon } from '../ui/Icon';
import { Mascot } from '../ui/Mascot';
import { Chevron, NameAndDetail } from '../ui/parts';
import { colors, fonts, layout, pillBox, type, unbounded } from '../ui/theme';
import { TopScrim } from '../ui/TopScrim';
import { useAppState } from '../data/AppState';
import { rankedSwaps } from '../data/logView';
import { useLog } from '../data/LogState';
import { track } from '../data/telemetry';
import { FixCard, MonthCard } from '../features/progress/MonthCard';
import { chartSummary, ProgressChart, shortVersion } from '../features/progress/ProgressChart';
import { ListCard, Score, scoreColor } from '../features/stack/parts';
import { products, stackHeadLine } from '../features/stack/stackCopy';
import { SCRIM, SwapTopBar, useBarBottom } from '../features/swaps/SwapParts';
import { nav } from '../ui/nav';
import { Text, useAccessibilityText } from '../ui/Text';

const WORD: Record<ScoreKind, string> = { clean: 'Clean', gains: 'Gains' };
const WEEK_ONE = 'One week in. I draw the line after week two.';

function Segments<T extends string>({
  options,
  value,
  onChange,
  width,
  testID,
}: {
  options: readonly { id: T; label: string }[];
  value: T;
  onChange: (id: T) => void;
  /** Undefined: as wide as its row. */
  width?: number;
  testID: string;
}) {
  return (
    <View style={[styles.seg, { width }]} accessibilityRole="tablist" testID={testID}>
      {options.map((o) => {
        const on = o.id === value;
        return (
          <Pressable
            key={o.id}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.id)}
            testID={`${testID}-${o.id}`}
            style={[styles.segItem, on && styles.segOn]}
          >
            <Text kind="body" style={[styles.segText, { color: on ? colors.ink : colors.muted }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function HeadCard({ label, value, word, sub, testID, bare }: { label: string; value: number | null; word: string; sub: string; testID: string; bare?: boolean }) {
  return (
    <View style={styles.headCard} accessible accessibilityLabel={`${label === 'STACK' ? 'Stack' : 'This week'}: ${value !== null ? `${word} ${value}, ` : bare ? '' : 'none, '}${sub}`} testID={testID}>
      <Text kind="label" style={type.label}>{label}</Text>
      <View style={[styles.headLine, useAccessibilityText() && styles.wrap]}>
        {value !== null ? (
          <>
            <Text kind="score" style={[styles.headNumber, { color: scoreColor(value) }]}>{value}</Text>
            <Text kind="body" style={styles.headWord}>{word}</Text>
          </>
        ) : bare ? null : (
          <Text kind="score" style={[styles.headNumber, styles.headNone]}>None</Text>
        )}
      </View>
      <Text kind="body" style={styles.headSub}>{sub}</Text>
    </View>
  );
}

function Legend() {
  return (
    <View style={styles.legend}>
      <View style={styles.legendItem}>
        <View style={[styles.dot, { backgroundColor: colors.muted }]} />
        <Text kind="body" style={styles.legendText}>Your scans</Text>
      </View>
      <View style={styles.legendItem}>
        <View style={styles.dash} />
        <Text kind="body" style={styles.legendText}>Stack</Text>
      </View>
      <View style={styles.legendItem}>
        <View style={[styles.dot, styles.openDot]} />
        <Text kind="body" style={styles.legendText}>Under 3, or so far</Text>
      </View>
    </View>
  );
}

function WeekRow({ week, kind, first, index }: { week: WeekPoint; kind: ScoreKind; first: boolean; index: number }) {
  const v = valueFor(week.average, kind);
  const n = countFor(week.average, kind);
  const label = weekRange(week.start);
  if (week.average.n === 0) {
    return (
      <View style={[styles.weekRow, !first && styles.divider]} testID={`week-${index}`}>
        <View style={styles.flex}>
          <Text kind="body" style={type.rowTitle}>{label}</Text>
          <Text kind="body" style={type.secondary}>{week.current ? 'No scans yet' : 'No scans'}</Text>
        </View>
      </View>
    );
  }
  const sub = v === null ? 'No Gains scores' : `${products(n)}${week.current ? ', so far' : ''}`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${sub}${v !== null ? `, ${WORD[kind]} ${v}` : ''}`}
      onPress={() => nav.push({ pathname: '/history', params: { week: week.start } })}
      testID={`week-${index}`}
      style={({ pressed }) => [styles.weekRow, !first && styles.divider, pressed && { opacity: 0.6 }]}
    >
      <View style={styles.flex}>
        <Text kind="body" style={type.rowTitle}>{label}</Text>
        <Text kind="body" style={[type.secondary, styles.tabular]}>{sub}</Text>
      </View>
      {v !== null ? <Score value={v} /> : null}
      <Chevron />
    </Pressable>
  );
}

export default function ProgressScreen() {
  const insets = useSafeAreaInsets();
  const barBottom = useBarBottom();
  const { width } = useWindowDimensions();
  const { rules } = useAppState();
  const log = useLog();
  const { checkin } = useLocalSearchParams<{ checkin?: string }>();
  const day = parseCheckinDay(checkin);
  const { history, scoreOf, installWeek, today } = log;
  // A check-in that has come: on or before today, after the week stack was installed.
  const month = useMemo(
    () => (day && installWeek && day > installWeek && day <= today ? checkinMonth({ day, scans: history.scans, stackEvents: history.stackEvents, scoreOf }) : null),
    [day, installWeek, today, history, scoreOf],
  );
  const [kind, setKind] = useState<ScoreKind>('clean');
  // Until the person picks one: all weeks when an older check-in's 4 weeks start before the last
  // 12, else the last 12. Worked out every render, as the log can load after the screen opens.
  const [picked, setRange] = useState<ChartRange | null>(null);
  const range: ChartRange = picked ?? (month && month.start < (chartWeeks(log.progress, 'recent').weeks[0]?.start ?? '') ? 'all' : 'recent');
  const opened = month?.day ?? null;
  useEffect(() => {
    if (month) track({ name: 'checkin_opened', props: { scans: month.scans, change: monthChange(month) } });
    // Once for each check-in opened, not again as the log changes under it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opened]);
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.value = event.contentOffset.y;
  });

  const { progress } = log;
  const now = progress.weeks[progress.weeks.length - 1];
  const { weeks, slots } = chartWeeks(progress, range);
  const ticks = ticksFor(progress, weeks, kind);
  const change = weekChange(progress, kind);
  const chartWidth = width - layout.side * 2 - 24;
  const word = WORD[kind];
  const fix = rankedSwaps(log.stack)[0] ?? null;
  const shade = month ? { from: month.start, to: addDays(month.day, -7), label: '4 WEEKS' } : null;
  // At the accessibility sizes the two head cards, and the two switches, stack instead of sharing a row.
  const big = useAccessibilityText();

  return (
    <View style={styles.screen} testID="progress">
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, { paddingTop: barBottom + 16, paddingBottom: Math.max(insets.bottom, 16) + 24 }]}
      >
        {month ? (
          <>
            <MonthCard month={month} log={log} onScan={() => nav.push('/scan')} onPick={() => nav.navigate('/stack')} />
            {fix ? <FixCard fix={fix} onSwap={() => nav.navigate('/swaps')} /> : null}
          </>
        ) : null}
        {now && !month ? (
          <>
            <View style={[styles.heads, big && styles.stacked]}>
              <HeadCard
                testID="head-week"
                label="THIS WEEK"
                value={valueFor(now.average, kind)}
                word={word}
                sub={kind === 'clean' ? `${products(now.average.n)} scanned` : `${products(now.average.nGains)} with Gains`}
              />
              <HeadCard
                testID="head-stack"
                label="STACK"
                bare={log.stack.length === 0}
                value={valueFor(log.stackScore, kind)}
                word={word}
                sub={kind === 'clean' || log.stack.length === 0 ? stackHeadLine(log.stackScore, log.stack.length) : `${products(log.stackScore.nGains)} with Gains`}
              />
            </View>
            <View style={styles.change}>
              {change !== null ? (
                <>
                  <Icon name={change >= 0 ? 'up' : 'down'} size={15} color={colors.muted} strokeWidth={2.6} />
                  <Text kind="body" style={styles.changeText} testID="week-change">
                    {change === 0 ? 'Level with last week.' : `${change > 0 ? 'Up' : 'Down'} ${Math.abs(change)} from last week.`}
                  </Text>
                </>
              ) : null}
            </View>
          </>
        ) : null}
        {now ? (
          <>
            <View style={styles.chartCard}>
              <View style={[styles.controls, big && styles.stacked]}>
                <Segments
                  testID="score-kind"
                  width={big ? undefined : 150}
                  value={kind}
                  onChange={setKind}
                  options={[
                    { id: 'clean', label: 'Clean' },
                    { id: 'gains', label: 'Gains' },
                  ]}
                />
                <Segments
                  testID="range"
                  width={big ? undefined : 136}
                  value={range}
                  onChange={setRange}
                  options={[
                    { id: 'recent', label: '12 weeks' },
                    { id: 'all', label: 'All' },
                  ]}
                />
              </View>
              <View style={styles.chart} accessible accessibilityRole="image" accessibilityLabel={`${chartSummary(weeks, kind, ticks)}${progress.weeks.length === 1 ? ` ${WEEK_ONE}` : ''}`} testID="progress-chart">
                <ProgressChart width={chartWidth} weeks={weeks} slots={slots} kind={kind} ticks={ticks} shade={shade} />
                {progress.weeks.length === 1 ? (
                  <View style={big ? styles.weekOneUnder : styles.weekOne}>
                    <Mascot width={44} />
                    <Text kind="body" style={styles.weekOneText}>{WEEK_ONE}</Text>
                  </View>
                ) : null}
              </View>
              <Legend />
              {ticks.map((t) => {
                const note = `Weeks before ${shortDate(t.day)} were redone under v${shortVersion(t.version)}.`;
                return (
                  <View key={t.version} style={styles.note} accessible accessibilityLabel={note} testID="method-note">
                    <Icon name="info" size={18} color={colors.text} strokeWidth={2.2} />
                    <Text kind="body" style={styles.noteText}>{note}</Text>
                  </View>
                );
              })}
              <Pressable
                accessibilityRole="button"
                onPress={() => nav.push({ pathname: '/methodology', params: { at: 'weeks' } })}
                testID="how-this-works"
                style={({ pressed }) => [styles.howRow, pressed && { opacity: 0.6 }]}
              >
                <TintIcon icon="book" color={colors.muted} alpha={0.12} size={32} iconSize={16} strokeWidth={2} />
                <NameAndDetail name="How this works" detail={`Method v${methodVersion(rules)}`} nameStyle={styles.howText} />
                <Chevron />
              </Pressable>
            </View>

            <Text kind="label" style={[type.label, styles.weeksLabel]}>WEEKS</Text>
            <ListCard style={styles.weekList}>
              {[...progress.weeks].reverse().map((w, i) => (
                <WeekRow key={w.start} week={w} kind={kind} first={i === 0} index={i} />
              ))}
            </ListCard>
          </>
        ) : null}
      </Animated.ScrollView>
      <TopScrim scrollY={scrollY} height={barBottom + SCRIM.extra} solid={SCRIM.solid} fadeOver={SCRIM.fadeOver} />
      <SwapTopBar title="Progress" back="Back to Home" />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: layout.side },
  flex: { flex: 1, minWidth: 0 },
  tabular: { fontVariant: ['tabular-nums'] },
  heads: { flexDirection: 'row', gap: 10 },
  stacked: { flexDirection: 'column', alignItems: 'stretch' },
  headCard: { flex: 1, minWidth: 0, padding: 14, borderRadius: 18, backgroundColor: colors.surface },
  headLine: { marginTop: 8, flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  wrap: { flexWrap: 'wrap' },
  headNumber: { ...unbounded(40, 42, -1.6), fontVariant: ['tabular-nums'] },
  headNone: { color: colors.muted, fontSize: 26, lineHeight: 42 },
  headWord: { fontFamily: fonts.manrope800, fontSize: 13, color: colors.text },
  headSub: { marginTop: 6, fontFamily: fonts.manrope600, fontSize: 12, lineHeight: 16, color: colors.muted, fontVariant: ['tabular-nums'] },
  change: { marginTop: 12, minHeight: 20, flexDirection: 'row', alignItems: 'center', gap: 6 },
  changeText: { fontFamily: fonts.manrope700, fontSize: 13, color: colors.text },
  chartCard: { marginTop: 12, paddingTop: 14, paddingHorizontal: 12, paddingBottom: 4, borderRadius: 22, backgroundColor: colors.surface },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  seg: { flexDirection: 'row', gap: 2, padding: 3, borderRadius: 999, backgroundColor: colors.background },
  segItem: { flex: 1, ...pillBox(30, { fontSize: 13 }), borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  segOn: { backgroundColor: colors.text },
  segText: { fontFamily: fonts.manrope800, fontSize: 13 },
  chart: { marginTop: 14 },
  weekOne: { position: 'absolute', left: 112, right: 6, top: 34, flexDirection: 'row', alignItems: 'center', gap: 10 },
  // Under the chart at the accessibility sizes, where the line is too big to sit in the chart.
  weekOneUnder: { marginTop: 8, flexDirection: 'row', alignItems: 'center', gap: 10 },
  weekOneText: { flex: 1, fontFamily: fonts.manrope700, fontSize: 13, lineHeight: 18, color: colors.text },
  legend: { marginTop: 10, flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 6 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendText: { fontFamily: fonts.manrope700, fontSize: 12, color: colors.muted },
  dot: { width: 10, height: 10, borderRadius: 999 },
  openDot: { borderWidth: 2, borderColor: colors.muted },
  dash: { width: 18, borderTopWidth: 2, borderStyle: 'dashed', borderColor: 'rgba(242,241,238,0.5)' },
  note: { marginTop: 12, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 14, backgroundColor: colors.surface2, flexDirection: 'row', alignItems: 'center', gap: 10 },
  noteText: { flex: 1, fontFamily: fonts.manrope700, fontSize: 13, lineHeight: 18, color: colors.text },
  howRow: { marginTop: 8, minHeight: 50, paddingVertical: 8, paddingHorizontal: 2, borderTopWidth: 1, borderTopColor: colors.line, flexDirection: 'row', alignItems: 'center', gap: 12 },
  howText: { fontSize: 14 },
  weeksLabel: { marginTop: 20 },
  weekList: { marginTop: 8, paddingVertical: 0 },
  weekRow: { minHeight: 56, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 12 },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
});
