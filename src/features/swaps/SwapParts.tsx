/**
 * Pieces of the swap screens, sized from the approved milestone 4 boards
 * (data/stack-m4-swaps/design: 1a, 2a, 2c, 3, 4a, 4b, 5 and 6).
 */
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { dropRows, type Swaps } from '../../core/swaps';
import { buyOf, openStore } from './buyCheck';
import type { SwapsView } from './useSwaps';
import { Card, IconButton, TintIcon } from '../../ui/components';
import { keepTogether } from '../../ui/copy';
import { Icon, type IconName } from '../../ui/Icon';
import { Mascot } from '../../ui/Mascot';
import { Dot } from '../../ui/parts';
import { Swatch } from '../../ui/Swatch';
import { bandColor, colors, fonts, layout, pillBox, type, unbounded } from '../../ui/theme';
import { bandFor } from '../../core/gains';
import {
  buyButton,
  dropDetail,
  dropPoints,
  dropSummary,
  noPriceSourceLine,
  pickPriceLine,
  scoresLine,
  shortDate,
  swapVerdict,
  yourPriceLine,
  type ShownPick,
  type SwapSort,
} from './swapCopy';
import { nav } from '../../ui/nav';
import { Text, useAccessibilityText } from '../../ui/Text';

export const scoreColor = (score: number) => bandColor[bandFor(score)];

/** The back button, the screen title centred, and an optional button on the right. */
export function SwapTopBar({ title, back, right }: { title: string; back: string; right?: ReactNode }) {
  const insets = useSafeAreaInsets();
  // The bar is one button tall, so at the accessibility sizes a long title ("Better
  // pre-workouts", a week's dates) shrinks to fit its one line instead of losing its end.
  const big = useAccessibilityText();
  return (
    <View style={[styles.topBar, { top: insets.top + 6 }]} pointerEvents="box-none">
      <IconButton icon="back" label={back} strokeWidth={2.2} onPress={() => nav.back()} testID="back" />
      <Text
        kind="title"
        style={styles.title}
        accessibilityRole="header"
        numberOfLines={1}
        adjustsFontSizeToFit={big}
        minimumFontScale={0.5}
      >
        {title}
      </Text>
      {right ?? <View style={styles.barSpacer} />}
    </View>
  );
}

/** The scrim under the top bar: as tall and as solid as the other pages' (src/ui/Page.tsx). */
export const SCRIM = { extra: 28, solid: 0.75, fadeOver: 40 } as const;

/** Where content starts under the top bar. */
export function useBarBottom(): number {
  const insets = useSafeAreaInsets();
  return insets.top + 6 + layout.iconButton;
}

/**
 * A pick's store button, or a no-price pick's web search: opens the link in the browser and
 * records nothing. We can't see purchases, so back in the app "Did you buy it?" asks, and only a
 * Yes makes the swap (buyCheck.ts).
 */
export function goToStore(view: Pick<SwapsView, 'swaps' | 'fromCode' | 'yourName'>, pick: ShownPick, url: string): void {
  void openStore(buyOf(view.swaps, { code: view.fromCode, name: view.yourName }, pick, Date.now()), url);
}

function Side({
  seed,
  name,
  clean,
  second,
  priceLine,
  stacked,
  testID,
}: {
  seed: string;
  name: string;
  clean: number | null;
  second: string;
  priceLine: string;
  stacked: boolean;
  testID: string;
}) {
  const color = clean === null ? colors.muted : scoreColor(clean);
  const good = color === colors.good;
  return (
    <View style={stacked ? styles.sideStacked : styles.side} testID={testID}>
      <View>
        <Swatch seed={seed} size="card" fill />
        <View style={[styles.mark, { backgroundColor: color }]}>
          <Icon name={good ? 'check' : 'x'} size={12} color={colors.ink} strokeWidth={3} />
        </View>
      </View>
      <Text kind="body" style={styles.sideName} lines={3}>
        {name}
      </Text>
      <Text kind="body" style={styles.sideScores}>
        <Text kind="body" style={{ color }}>{clean === null ? 'No Clean score' : `Clean ${clean}`}</Text>
        <Text kind="body" style={styles.sideSecond}> · {second}</Text>
      </Text>
      <Text kind="body" style={styles.sidePrice}>{priceLine}</Text>
    </View>
  );
}

/** "THE SWAP": yours against the best pick, and one line on what changes. */
export function SwapCard({ swaps, yourName, pick, onPress }: { swaps: Swaps; yourName: string; pick: ShownPick; onPress: () => void }) {
  const yours = swaps.yours;
  const yourSecond = swaps.kind === 'food' ? `Gains ${yours.gains?.score ?? 0}` : `${yours.safety?.passed ?? 0} checks`;
  const theirSecond = pick.gains ? `Gains ${pick.gains.score}` : `${pick.safety?.passed ?? 0} checks`;
  // At the accessibility sizes two names side by side break mid-word, so yours goes above the
  // pick, with the arrow pointing down between them.
  const big = useAccessibilityText();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`The swap: ${pick.name} instead of yours. ${swapVerdict(swaps, pick)}`}
      onPress={onPress}
      testID="swap-card"
      style={({ pressed }) => [styles.swapCard, pressed && { opacity: 0.85 }]}
    >
      <View style={styles.swapMascot} pointerEvents="none">
        <Mascot width={52} face="shades" />
      </View>
      <Text kind="label" style={type.label}>THE SWAP</Text>
      <View style={big ? styles.sidesStacked : styles.sides}>
        <Side
          seed={yours.entry?.brand ?? yourName}
          name={yourName}
          clean={yours.clean?.yourScore ?? null}
          second={yourSecond}
          priceLine={yourPriceLine(swaps)}
          stacked={big}
          testID="swap-yours"
        />
        <View style={big ? styles.arrowDown : styles.arrow}>
          <Icon name="arrow" size={20} color={colors.muted} strokeWidth={2.2} />
        </View>
        <Side
          seed={pick.brand || pick.name}
          name={pick.name}
          clean={pick.clean.yourScore}
          second={theirSecond}
          priceLine={pick.priced ? pickPriceLine(pick.priced) : 'No price yet'}
          stacked={big}
          testID="swap-pick"
        />
      </View>
      <Text kind="title" style={styles.verdict}>{swapVerdict(swaps, pick)}</Text>
    </Pressable>
  );
}

/** The order chips; the chosen one is filled. */
export function SortChips({
  choices,
  value,
  onChange,
  style,
}: {
  choices: { id: SwapSort; label: string }[];
  value: SwapSort;
  onChange: (sort: SwapSort) => void;
  style?: StyleProp<ViewStyle>;
}) {
  // At the accessibility sizes the chips wrap onto more lines rather than run off the edge.
  const big = useAccessibilityText();
  return (
    <View style={[styles.chips, big && styles.chipsWrap, style]} accessibilityRole="tablist">
      {choices.map((c) => {
        const on = c.id === value;
        return (
          <Pressable
            key={c.id}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(c.id)}
            testID={`sort-${c.id}`}
            style={({ pressed }) => [styles.chip, on ? styles.chipOn : styles.chipOff, pressed && { opacity: 0.7 }]}
          >
            <Text kind="body" style={[styles.chipText, on && { color: colors.ink }]}>{c.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A small pill on a row: filled "Buy", or outlined "Search" for a no-price pick. */
function RowPill({ label, filled, onPress, testID }: { label: string; filled: boolean; onPress: () => void; testID: string }) {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={filled ? label : `${label} the web for it`}
      onPress={onPress}
      hitSlop={6}
      testID={testID}
      style={({ pressed }) => [styles.rowPill, filled ? styles.rowPillFilled : styles.rowPillOutline, pressed && { opacity: 0.7 }]}
    >
      <Text kind="body" style={[styles.rowPillText, filled && { color: colors.ink }]}>{label}</Text>
    </Pressable>
  );
}

/** The short disclosure that goes with every paid button. */
export function PaidLinkLabel({ testID, style }: { testID?: string; style?: StyleProp<TextStyle> }) {
  return (
    <Text kind="body" style={[styles.paidLabel, style]} testID={testID}>
      Paid link
    </Text>
  );
}

/** One pick in a list: priced (price and Buy) or not (source, scores and Search). */
export function PickRow({
  pick,
  first,
  onOpen,
  onStore,
  idPrefix = '',
}: {
  pick: ShownPick;
  first: boolean;
  onOpen: () => void;
  onStore: () => void;
  /** Before each test ID, for a screen stacked over another list of the same picks (See all). */
  idPrefix?: string;
}) {
  const color = scoreColor(pick.clean.yourScore);
  const priced = pick.priced;
  const old = priced?.age === 'old';
  const buy = buyButton(priced?.link.paid ?? false);
  // At the accessibility sizes the price and its button go under the name, which then has the
  // row's whole width.
  const big = useAccessibilityText();
  return (
    <View style={[styles.pickRow, big && styles.pickRowStacked, !first && styles.divider]} testID={`${idPrefix}pick-${pick.key}`}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${pick.name}. ${scoresLine(pick)}`}
        onPress={onOpen}
        style={({ pressed }) => [styles.pickOpen, big && styles.pickOpenStacked, pressed && { opacity: 0.6 }]}
      >
        <Swatch seed={pick.brand || pick.name} />
        <View style={styles.pickText}>
          <Text kind="body" style={styles.pickName} lines={2}>
            {pick.name}
          </Text>
          <Text kind="body" style={[styles.pickSub, old && { color: colors.caution }]} lines={1}>
            {priced
              ? `${priced.entry.store.name} · price ${old ? 'from' : 'as of'} ${shortDate(priced.entry.price.checked)}`
              : noPriceSourceLine(pick.noPrice!.candidate)}
          </Text>
          <View style={styles.pickScores}>
            <Dot color={color} size={8} />
            <Text kind="body" style={styles.pickScoresText}>
              {priced ? `Clean ${pick.clean.yourScore} · ${priced.perGram !== null ? `$${priced.perGram.toFixed(2)}/g` : pickPriceLine(priced)}` : scoresLine(pick)}
            </Text>
          </View>
        </View>
      </Pressable>
      {priced ? (
        <View style={big ? styles.pickRightStacked : styles.pickRight}>
          <Text kind="body" style={styles.pickPrice}>${priced.perServing.toFixed(2)}</Text>
          <RowPill label={buy.label} filled onPress={onStore} testID={`${idPrefix}buy-${pick.key}`} />
          {buy.showPaidLabel ? <PaidLinkLabel testID={`${idPrefix}paid-${pick.key}`} /> : null}
        </View>
      ) : (
        <View style={big && styles.pickRightStacked}>
          <RowPill label="Search" filled={false} onPress={onStore} testID={`${idPrefix}search-${pick.key}`} />
        </View>
      )}
    </View>
  );
}

/** A section label with a link on the right: "ALSO CLEANER, NO PRICE YET ... See all 25 >". */
export function SectionHead({ title, link, onLink, style }: { title: string; link?: string; onLink?: () => void; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[styles.sectionHead, useAccessibilityText() && styles.sectionHeadWrap, style]}>
      <Text kind="label" style={[type.label, styles.shrink]}>{title}</Text>
      {link ? (
        <Pressable accessibilityRole="button" onPress={onLink} hitSlop={8} testID="see-all" style={({ pressed }) => [styles.seeAll, pressed && { opacity: 0.6 }]}>
          <Text kind="body" style={styles.seeAllText}>{link}</Text>
          <Icon name="chevron" size={16} color={colors.text} strokeWidth={2.4} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** A row with a round tinted icon, a title and a muted line. */
export function InfoRow({
  icon,
  title,
  detail,
  first,
  height = 58,
  color = colors.muted,
  testID,
}: {
  icon: IconName;
  title: string;
  detail: string;
  first?: boolean;
  height?: number;
  color?: string;
  testID?: string;
}) {
  return (
    <View style={[styles.infoRow, { minHeight: height }, !first && styles.divider]} testID={testID}>
      <TintIcon icon={icon} color={color} alpha={color === colors.muted ? 0.12 : 0.14} size={36} iconSize={18} strokeWidth={2} />
      <View style={styles.pickText}>
        <Text kind="body" style={[type.rowTitle, color !== colors.muted && { color }]}>{title}</Text>
        <Text kind="body" style={type.secondary}>{keepTogether(detail)}</Text>
      </View>
    </View>
  );
}

/** "Clean 37 → 82 | Gains 71 → 81" (pre-workouts: checks passed). */
export function CompareCard({ swaps, pick }: { swaps: Swaps; pick: ShownPick }) {
  const yours = swaps.yours;
  // At the accessibility sizes the two cells go one above the other, each with the full width.
  const big = useAccessibilityText();
  const second =
    swaps.kind === 'food'
      ? { label: 'Gains', from: yours.gains?.score ?? 0, to: pick.gains?.score ?? 0, colored: true }
      : { label: 'Checks', from: yours.safety?.passed ?? 0, to: pick.safety?.passed ?? 0, colored: false };
  return (
    <Card>
      <View style={[styles.compare, big && styles.compareStacked]}>
        <Cell label="Clean" from={yours.clean?.yourScore ?? null} to={pick.clean.yourScore} colored stacked={big} />
        <View style={big ? styles.compareDividerFlat : styles.compareDivider} />
        <Cell label={second.label} from={second.from} to={second.to} colored={second.colored} stacked={big} />
      </View>
    </Card>
  );
}

function Cell({ label, from, to, colored, stacked }: { label: string; from: number | null; to: number; colored: boolean; stacked: boolean }) {
  const tint = (n: number | null) => (n === null ? colors.muted : colored ? scoreColor(n) : colors.text);
  return (
    <View style={[styles.cell, stacked && styles.cellStacked]} accessible accessibilityLabel={`${label} ${from ?? 'none'} to ${to}`}>
      <Text kind="body" style={[type.rowTitle, styles.cellLabel]}>{label}</Text>
      <Text kind="body" style={[styles.cellNum, { color: tint(from) }]}>{from ?? '–'}</Text>
      <Icon name="arrow" size={14} color={colors.muted} strokeWidth={2.2} />
      <Text kind="body" style={[styles.cellNum, { color: tint(to) }]}>{to}</Text>
    </View>
  );
}

/** "WHAT YOU DROP": one row per Clean rule that differs, top three then "And N more". */
export function DropList({ swaps, pick, style }: { swaps: Swaps; pick: ShownPick; style?: StyleProp<ViewStyle> }) {
  const big = useAccessibilityText();
  const yours = swaps.yours.clean;
  if (!yours) return null;
  const rows = dropRows(yours, pick.clean);
  if (rows.length === 0) return null;
  const { shown, rest } = dropSummary(rows);
  const total = pick.clean.yourScore - yours.yourScore;
  return (
    <View style={style}>
      <View style={[styles.sectionHead, big && styles.sectionHeadWrap]}>
        <Text kind="label" style={[type.label, styles.shrink]}>WHAT YOU DROP</Text>
        <Text kind="body" style={styles.inAll}>{`${dropPoints(total)} Clean in all`}</Text>
      </View>
      <Card style={{ marginTop: 8 }}>
        {shown.map((r, i) => (
          <DropLine
            key={r.ruleId}
            first={i === 0}
            title={r.title}
            detail={dropDetail(r, yours, pick.clean)}
            points={r.points}
          />
        ))}
        {rest ? <DropLine first={false} compact title={`And ${rest.count} more`} detail={rest.titles} points={rest.points} /> : null}
      </Card>
    </View>
  );
}

function DropLine({ title, detail, points, first, compact }: { title: string; detail: string; points: number; first: boolean; compact?: boolean }) {
  const color = points > 0 ? colors.good : colors.bad;
  return (
    <View
      style={[styles.dropLine, { minHeight: compact ? 44 : 52, paddingVertical: compact ? 9 : 10 }, !first && styles.divider]}
      accessible
      accessibilityLabel={`${title}. ${detail}. ${points > 0 ? 'plus' : 'minus'} ${Math.abs(points)} Clean`}
    >
      <Dot color={color} />
      <View style={styles.pickText}>
        <Text kind="body" style={type.rowTitle}>{title}</Text>
        {detail ? <Text kind="body" style={type.secondary}>{keepTogether(detail)}</Text> : null}
      </View>
      <Text kind="body" style={[styles.dropPoints, { color }]}>{dropPoints(points)}</Text>
    </View>
  );
}

export const swapStyles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  footnote: {
    textAlign: 'center',
    fontFamily: fonts.manrope600,
    fontSize: 12,
    lineHeight: 17,
    color: colors.muted,
    paddingHorizontal: 4,
  },
});

const styles = StyleSheet.create({
  topBar: {
    position: 'absolute',
    left: layout.side,
    right: layout.side,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: { ...unbounded(18, 23), color: colors.text, flexShrink: 1, textAlign: 'center' },
  barSpacer: { width: layout.iconButton },
  swapCard: { padding: 16, borderRadius: 22, backgroundColor: colors.surface },
  swapMascot: { position: 'absolute', right: 12, top: -28 },
  sides: { marginTop: 12, flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  side: { flex: 1, minWidth: 0 },
  sidesStacked: { marginTop: 12 },
  sideStacked: { minWidth: 0 },
  mark: { position: 'absolute', left: 8, top: 8, width: 20, height: 20, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  sideName: { marginTop: 8, fontFamily: fonts.manrope800, fontSize: 14, lineHeight: 18, color: colors.text },
  sideScores: { marginTop: 4, fontFamily: fonts.manrope800, fontSize: 13, lineHeight: 18, fontVariant: ['tabular-nums'] },
  sideSecond: { color: colors.muted, fontFamily: fonts.manrope700 },
  sidePrice: { fontFamily: fonts.manrope600, fontSize: 12, lineHeight: 17, color: colors.muted, fontVariant: ['tabular-nums'] },
  arrow: { width: 24, height: 64, alignItems: 'center', justifyContent: 'center' },
  arrowDown: { height: 32, width: 24, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '90deg' }] },
  verdict: { ...unbounded(15, 19), marginTop: 14, color: colors.text },
  chips: { flexDirection: 'row', gap: 8, overflow: 'hidden' },
  chipsWrap: { flexWrap: 'wrap' },
  chip: { ...pillBox(34, { fontSize: 13 }, 1.5), paddingHorizontal: 12, borderRadius: 999, justifyContent: 'center' },
  chipOn: { backgroundColor: colors.text },
  chipOff: { borderWidth: 1.5, borderColor: colors.line, paddingHorizontal: 10.5 },
  chipText: { fontFamily: fonts.manrope800, fontSize: 13, color: colors.text },
  pickRow: { minHeight: 84, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  pickOpen: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 12 },
  pickRowStacked: { flexDirection: 'column', alignItems: 'stretch' },
  pickOpenStacked: { flex: 0 },
  pickText: { flex: 1, minWidth: 0 },
  pickName: { fontFamily: fonts.manrope800, fontSize: 15, lineHeight: 20, color: colors.text },
  pickSub: { marginTop: 2, fontFamily: fonts.manrope600, fontSize: 12, lineHeight: 16, color: colors.muted },
  pickScores: { marginTop: 3, flexDirection: 'row', alignItems: 'center', gap: 6 },
  pickScoresText: { fontFamily: fonts.manrope700, fontSize: 12, lineHeight: 16, color: colors.text, fontVariant: ['tabular-nums'] },
  pickRight: { alignItems: 'flex-end', gap: 6 },
  pickRightStacked: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: 10 },
  pickPrice: { fontFamily: fonts.manrope800, fontSize: 15, lineHeight: 20, color: colors.text, fontVariant: ['tabular-nums'] },
  paidLabel: { fontFamily: fonts.manrope800, fontSize: 11, color: colors.muted },
  rowPill: { ...pillBox(30, { fontSize: 13 }, 1.5), paddingHorizontal: 14, borderRadius: 999, justifyContent: 'center' },
  rowPillFilled: { backgroundColor: colors.text },
  rowPillOutline: { borderWidth: 1.5, borderColor: colors.line, paddingHorizontal: 12.5 },
  rowPillText: { fontFamily: fonts.manrope800, fontSize: 13, color: colors.text },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  // At the accessibility sizes the link goes under a title too long to share its line.
  sectionHeadWrap: { flexWrap: 'wrap' },
  shrink: { flexShrink: 1 },
  seeAll: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  seeAllText: { fontFamily: fonts.manrope800, fontSize: 13, color: colors.text, fontVariant: ['tabular-nums'] },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  compare: { minHeight: 56, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 14 },
  compareDivider: { width: 1, alignSelf: 'stretch', backgroundColor: colors.line, marginVertical: -2 },
  compareStacked: { flexDirection: 'column', alignItems: 'stretch', gap: 10 },
  compareDividerFlat: { height: 1, backgroundColor: colors.line },
  cell: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8 },
  cellStacked: { flex: 0 },
  cellLabel: { flex: 1 },
  cellNum: { fontFamily: fonts.manrope800, fontSize: 15, fontVariant: ['tabular-nums'] },
  inAll: { fontFamily: fonts.manrope600, fontSize: 12, color: colors.muted, fontVariant: ['tabular-nums'] },
  dropLine: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  dropPoints: { fontFamily: fonts.manrope800, fontSize: 15, fontVariant: ['tabular-nums'] },
});
