/**
 * The stack score pane (approved boards H08 and H09), a sheet over Home opened by tapping the
 * stack score card: the score with what the best swap lands it on; the person's numbers (this
 * week, which opens Progress, the Gains average, added sugar across the stack, scans and swaps);
 * the dyes and sweeteners on the stack's labels; and each product's pull on the average. The
 * footer swaps the product that helps most, or opens Stack.
 */
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useAppState } from '../data/AppState';
import { rankedSwaps } from '../data/logView';
import { useLog } from '../data/LogState';
import { BandMeter } from '../features/home/HomeParts';
import { countLabel, weekDelta } from '../features/home/homeModel';
import { addedSugar, ADDED_SUGAR_DAILY_VALUE_G, labelFlags, paneRows, pullText, shortName, type PaneRow } from '../features/home/scorePane';
import { useOpenProduct, useOpenSwaps } from '../features/stack/openProduct';
import { ListCard, ProductRow, scoreColor, SectionHead } from '../features/stack/parts';
import { formOf, leavesSomeOut, products, stackLine, weekEmptyLine } from '../features/stack/stackCopy';
import { PillButton } from '../ui/components';
import { keepTogether } from '../ui/copy';
import { Chevron, Dot } from '../ui/parts';
import { Sheet, SheetHead } from '../ui/Sheet';
import { colors, fonts, layout, type, unbounded } from '../ui/theme';
import { nav } from '../ui/nav';
import { Text } from '../ui/Text';

/** The boards' placeholder grey, as Home uses it for a week with no Clean score. */
const DIM = '#55575D';
/** The smallest pull that fills its half of the bar, so a stack of near-equal products keeps short bars. */
const MIN_FULL_PULL = 1;

export default function StackScoreSheet() {
  const log = useLog();
  const { rules, avoidList } = useAppState();
  const openProduct = useOpenProduct();
  const openSwaps = useOpenSwaps();
  const size = log.stack.length;
  const clean = log.stackScore.clean;
  const fix = rankedSwaps(log.stack).find((s) => s.swap.gain > 0) ?? null;
  const rows = paneRows(log.stack);
  // The biggest mover fills its half of the bar; the others are drawn against it.
  const fullPull = Math.max(MIN_FULL_PULL, ...rows.map((r) => Math.abs(r.pull ?? 0)));
  const sugar = addedSugar(log.stack);
  const flags = labelFlags(log.stack, rules.clean, avoidList);
  const week = log.progress.weeks[log.progress.weeks.length - 1]?.average ?? null;
  const delta = weekDelta(log.progress);
  const gains = log.stackScore.gains;
  const scans = log.history.scans.length;

  const openStack = () => {
    nav.back();
    nav.navigate('/stack');
  };
  const swap = () => {
    if (!fix) return;
    nav.back();
    openSwaps(fix);
  };

  // Side by side as drawn. When "Swap <name>" needs a second line (a narrow phone or a long
  // name) the button says "See the swap", which the line above already names; if that wraps too
  // (large text), the two stack, each full width. Each step is kept for that product.
  const swapName = fix ? `Swap ${shortName(fix.title)}` : null;
  const [fit, setFit] = useState<{ name: string; step: 1 | 2 } | null>(null);
  const step = swapName !== null && fit?.name === swapName ? fit.step : 0;
  const swapLabel = step === 0 ? swapName : 'See the swap';
  const stacked = step === 2;

  const footer = (
    <View style={[styles.footer, stacked && styles.footerStacked]}>
      {swapName && swapLabel ? (
        <PillButton
          label={swapLabel}
          accessibilityLabel={fix ? `Swap ${fix.title}` : undefined}
          onPress={swap}
          style={stacked ? undefined : styles.flex}
          onLayout={(e) => {
            if (step < 2 && e.nativeEvent.layout.height > layout.pillHeight + 0.5) setFit({ name: swapName, step: step === 0 ? 1 : 2 });
          }}
          testID="pane-swap"
        />
      ) : null}
      <PillButton
        label="Open Stack"
        onPress={openStack}
        color={fix ? colors.surface2 : colors.text}
        labelColor={fix ? colors.text : colors.ink}
        style={fix ? undefined : styles.flex}
        testID="pane-open-stack"
      />
    </View>
  );

  const sub = leavesSomeOut(log.stackScore, size) ? `${log.stackScore.n} of your ${products(size)}, averaged.` : `Your ${products(size)}, averaged.`;

  return (
    <Sheet label="Stack score" fill footer={footer} testID="stack-score-pane">
      <SheetHead title="Stack score" sub={size > 0 ? sub : 'Nothing in your stack yet.'} />
      {clean !== null ? (
        <View style={styles.scoreCard} accessible accessibilityLabel={`Stack score ${clean} out of 100.`}>
          <View style={styles.scoreRow}>
            <Text kind="score" style={[styles.bigScore, { color: scoreColor(clean) }]} testID="pane-score">
              {clean}
            </Text>
            <Text kind="body" style={styles.outOf}>/ 100</Text>
          </View>
          <View style={styles.meter}>
            <BandMeter score={clean} />
          </View>
          <View style={styles.scoreLine}>
            {fix ? (
              <Text kind="body" style={styles.lineText} testID="pane-swap-line">
                Swap {shortName(fix.title)} and it lands on <Text kind="title" style={styles.lands}>{clean + fix.swap.gain}</Text>.
              </Text>
            ) : (
              <Text kind="body" style={styles.lineText}>{stackLine(clean, log.stack)}</Text>
            )}
          </View>
        </View>
      ) : null}

      {size > 0 ? (
        <>
          <SectionHead label="YOUR NUMBERS" style={styles.section} />
          <View style={styles.grid}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={week && week.clean !== null ? `This week: Clean ${week.clean}, ${delta.text}. Opens Progress` : 'This week. Opens Progress'}
              onPress={() => {
                nav.back();
                nav.push('/progress');
              }}
              testID="pane-week"
              style={({ pressed }) => [styles.tile, pressed && { opacity: 0.7 }]}
            >
              <View style={styles.tileHead}>
                <Text kind="label" style={type.label}>THIS WEEK</Text>
                <Chevron />
              </View>
              {week && week.clean !== null ? (
                <>
                  <Text kind="title" style={[styles.tileValue, { color: scoreColor(week.clean) }]}>Clean {week.clean}</Text>
                  <Text kind="body"
                    style={[
                      styles.tileDetail,
                      {
                        color: delta.tone === 'up' ? colors.good : delta.tone === 'down' ? colors.bad : colors.muted,
                      },
                      delta.tone !== 'muted' && styles.strong,
                    ]}
                  >
                    {delta.text}
                  </Text>
                </>
              ) : (
                <>
                  <Text kind="title" style={[styles.tileValue, { color: DIM }]}>Clean ?</Text>
                  <Text kind="body" style={styles.tileDetail}>{weekEmptyLine(log.days.some((d) => d.scanned))}</Text>
                </>
              )}
            </Pressable>
            {gains !== null ? (
              <Tile
                label="GAINS"
                value={String(gains)}
                color={scoreColor(gains)}
                detail={`Average of ${log.stackScore.nGains} ${countLabel(log.stackScore.nGains, 'food')}`}
                testID="pane-gains"
              />
            ) : null}
            {sugar ? (
              <Tile
                label="ADDED SUGAR"
                value={`${sugar.grams} g`}
                detail={`${sugar.known < sugar.total ? `One serving each of ${sugar.known}` : 'One serving of each'} · ${sugar.percentOfDailyValue}% of ${ADDED_SUGAR_DAILY_VALUE_G} g`}
                testID="pane-sugar"
              />
            ) : null}
            <Tile label="SCANNED" value={String(scans)} detail={`${log.swapsMade} ${countLabel(log.swapsMade, 'swap')} made`} testID="pane-scanned" />
          </View>

          {flags.length > 0 ? (
            <>
              <SectionHead label="ON THE LABELS" style={styles.section} />
              <ListCard style={styles.list}>
                {flags.map((flag, i) => (
                  <View
                    key={flag.rule.id}
                    style={[styles.flag, i > 0 && styles.divider]}
                    accessible
                    accessibilityLabel={`${flag.rule.title}: in ${flag.products} of ${products(size)}. ${flag.found.join(', ')}`}
                    testID={`pane-flag-${flag.rule.id}`}
                  >
                    <Dot color={colors.caution} size={8} />
                    <View style={styles.flex}>
                      <Text kind="body" style={type.rowTitle}>{flag.rule.title}</Text>
                      <Text kind="body" style={type.secondary}>
                        {keepTogether(`In ${flag.products} of ${products(size)} · ${flag.found.join(', ')}`)}
                      </Text>
                    </View>
                  </View>
                ))}
              </ListCard>
            </>
          ) : null}

          <SectionHead label="WHAT MOVES IT" aside={clean !== null ? `Above ${clean} lifts it` : undefined} style={styles.section} />
          <ListCard style={styles.list}>
            {rows.map((row, i) => (
              <ProductRow
                key={row.entry.key}
                first={i === 0}
                seed={row.entry.row.brand ?? row.entry.code}
                form={formOf(row.entry)}
                title={row.entry.title}
                detail={<PullLine row={row} />}
                right={row.pull === null ? null : <PullBar pull={row.pull} full={fullPull} />}
                chevron={false}
                label={pullSpoken(row)}
                onPress={() => {
                  nav.back();
                  openProduct(row.entry);
                }}
                testID={`pane-row-${i}`}
              />
            ))}
          </ListCard>
        </>
      ) : null}
      <View style={styles.end} />
    </Sheet>
  );
}

function Tile({ label, value, color = colors.text, detail, testID }: { label: string; value: string; color?: string; detail: string; testID: string }) {
  return (
    <View style={styles.tile} accessible accessibilityLabel={`${label.toLowerCase()}: ${value}. ${detail}`} testID={testID}>
      <Text kind="label" style={type.label}>{label}</Text>
      <Text kind="title" style={[styles.tileValue, { color }]}>{value}</Text>
      <Text kind="body" style={styles.tileDetail}>{detail}</Text>
    </View>
  );
}

function PullLine({ row }: { row: PaneRow }) {
  if (row.clean === null || row.pull === null) return <Text kind="body" style={type.secondary}>No Clean score · not in the average</Text>;
  const up = row.pull >= 0;
  return (
    <Text kind="body" style={[type.secondary, styles.tabular]} lines={1}>
      <Text kind="body" style={[styles.strong, { color: scoreColor(row.clean) }]}>Clean {row.clean}</Text>
      {' · '}
      <Text kind="body" style={[styles.strong, { color: up ? colors.good : colors.bad }]}>{pullText(row.pull)}</Text> on the average
    </Text>
  );
}

function pullSpoken(row: PaneRow): string {
  if (row.clean === null || row.pull === null) return `${row.entry.title}. No Clean score, not in the average. Opens it`;
  const text = pullText(row.pull).replace('−', 'minus ').replace('+', 'plus ');
  return `${row.entry.title}. Clean ${row.clean}, ${text} on the average. Opens it`;
}

/** A bar centred on the average: sage to the right for a product above it, terracotta to the left below. */
function PullBar({ pull, full }: { pull: number; full: number }) {
  const half = `${Math.min(Math.abs(pull) / full, 1) * 50}%` as const;
  return (
    <View style={styles.pullTrack} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View
        style={[
          styles.pullFill,
          pull >= 0 ? { left: '50%', width: half, backgroundColor: colors.good } : { right: '50%', width: half, backgroundColor: colors.bad },
        ]}
      />
      <View style={styles.pullMid} />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  tabular: { fontVariant: ['tabular-nums'] },
  strong: { fontFamily: fonts.manrope800 },
  scoreCard: {
    marginTop: 16,
    padding: 16,
    borderRadius: 18,
    backgroundColor: colors.surface,
  },
  scoreRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  bigScore: { ...unbounded(52, 60, -2.08), fontVariant: ['tabular-nums'] },
  outOf: {
    fontFamily: fonts.manrope700,
    fontSize: 13,
    color: colors.muted,
    fontVariant: ['tabular-nums'],
  },
  meter: { marginTop: 12 },
  scoreLine: {
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  lineText: {
    fontFamily: fonts.manrope700,
    fontSize: 14,
    lineHeight: 20,
    color: colors.text,
  },
  lands: {
    ...unbounded(14, 20),
    color: colors.good,
    fontVariant: ['tabular-nums'],
  },
  section: { marginTop: 22 },
  grid: { marginTop: 8, flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: {
    flexBasis: '47%',
    flexGrow: 1,
    minWidth: 0,
    padding: 14,
    borderRadius: 18,
    backgroundColor: colors.surface,
  },
  tileHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  tileValue: {
    ...unbounded(24, 30, -0.48),
    marginTop: 6,
    fontVariant: ['tabular-nums'],
  },
  tileDetail: {
    marginTop: 2,
    fontFamily: fonts.manrope600,
    fontSize: 12,
    lineHeight: 17,
    color: colors.muted,
    fontVariant: ['tabular-nums'],
  },
  list: { marginTop: 8, paddingVertical: 0 },
  flag: {
    minHeight: 58,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  pullTrack: {
    width: 56,
    height: 6,
    borderRadius: 999,
    backgroundColor: colors.surface2,
  },
  pullFill: { position: 'absolute', top: 0, bottom: 0, borderRadius: 999 },
  pullMid: {
    position: 'absolute',
    left: 27,
    top: -3,
    bottom: -3,
    width: 2,
    backgroundColor: colors.chevron,
  },
  footer: { flexDirection: 'row', gap: 10 },
  footerStacked: { flexDirection: 'column' },
  end: { height: 16 },
});
