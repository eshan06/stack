/**
 * How this score works (approved designs 3a and 3b): a sheet over the result with a Clean tab
 * (start at 100, each rule with what the label says and what it cost) and a Gains tab (the
 * three parts, then the one-scale score and the category scale). An everyday food's Clean tab
 * shows the formula's points per 100 g, where they land on 0 to 100, then the ingredient rules.
 */
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { CleanFinding, CleanResult } from '../../core/clean';
import { bandFor } from '../../core/gains';
import { methodVersion } from '../../core/rules';
import { useAppState } from '../../data/AppState';
import { useScoredProduct, type ScoredProduct } from '../../features/result/useProduct';
import { Card } from '../../ui/components';
import {
  amount,
  breakdownLine,
  comparedWith,
  everydayNutrients,
  grams,
  keepTogether,
  MINUS,
  NOT_ON_FILE,
  per100,
  perServing,
  signed,
  sourceName,
  sourcesTitle,
} from '../../ui/copy';
import { Icon } from '../../ui/Icon';
import { Badge, Bar, Chevron, LabelRow, LevelMeter, NameAndDetail, Points, PressRow } from '../../ui/parts';
import { Sheet, SheetHead } from '../../ui/Sheet';
import { bandColor, colors, fonts, type, unbounded } from '../../ui/theme';
import { nav } from '../../ui/nav';
import { Text } from '../../ui/Text';

type Tab = 'clean' | 'gains';

function Segmented({
  tab,
  onChange,
  clean,
  gains,
}: {
  tab: Tab;
  onChange: (t: Tab) => void;
  clean: number;
  gains: number;
}) {
  const seg = (id: Tab, name: string, score: number) => {
    const on = tab === id;
    return (
      <Pressable
        accessibilityRole="tab"
        accessibilityState={{ selected: on }}
        onPress={() => onChange(id)}
        testID={`tab-${id}`}
        style={[styles.seg, on && { backgroundColor: colors.text }]}
      >
        <Text kind="body" style={[styles.segText, { color: on ? colors.ink : colors.muted }]}>{name}</Text>
        <Text kind="body" style={[styles.segText, { color: on ? colors.ink : colors.muted }]}>{score}</Text>
      </Pressable>
    );
  };
  return (
    <View accessibilityRole="tablist" style={styles.segmented}>
      {seg('clean', 'Clean', clean)}
      {seg('gains', 'Gains', gains)}
    </View>
  );
}

/** One breakdown row: title and what the label says, the FDA level, the points. */
function BreakdownRow({
  title,
  detail,
  points,
  level,
  mine,
  first,
  onPress,
}: {
  title: string;
  detail: string;
  points: number;
  level?: CleanFinding['level'];
  mine?: boolean;
  first: boolean;
  onPress?: () => void;
}) {
  const color = points === 0 ? colors.muted : points >= 10 ? colors.bad : colors.caution;
  return (
    <PressRow
      first={first}
      height={58}
      onPress={onPress}
      label={`${title}. ${detail}. ${points ? `Minus ${points}` : 'No'} points`}
    >
      <View style={styles.text}>
        <View style={styles.titleRow}>
          <Text kind="body" style={type.rowTitle}>{title}</Text>
          {mine ? <Badge text="YOUR LIST" /> : null}
        </View>
        <Text kind="body" style={type.secondary}>{keepTogether(detail)}</Text>
      </View>
      {level ? <LevelMeter level={level} /> : null}
      <View style={styles.pointsBox}>
        <Points text={signed(-points)} color={color} />
      </View>
    </PressRow>
  );
}

/**
 * One line of the formula: what the label says per 100 g, its level, and its points. A value the
 * record lacks (`points` null) says so in place of its amount, with no level and no points.
 */
function FormulaRow({
  title,
  detail,
  points,
  against,
  level,
  first,
  onPress,
}: {
  title: string;
  detail: string;
  points: number | null;
  /** Points against (calories, sugars...) or points for (fiber, protein...). */
  against: boolean;
  level?: CleanFinding['level'] | null;
  first: boolean;
  onPress: () => void;
}) {
  const color = !points ? colors.muted : against ? (level === 'high' ? colors.bad : colors.caution) : colors.good;
  const text = points === null ? '' : points === 0 ? '0' : against ? `+${points}` : `${MINUS}${points}`;
  return (
    <PressRow
      first={first}
      height={58}
      onPress={onPress}
      label={points === null ? `${title}. ${detail}` : `${title}. ${detail}. ${points} ${points === 1 ? 'point' : 'points'} ${against ? 'against' : 'for'}`}
    >
      <View style={styles.text}>
        <Text kind="body" style={type.rowTitle}>{title}</Text>
        <Text kind="body" style={type.secondary}>{keepTogether(detail)}</Text>
      </View>
      {level ? <LevelMeter level={level} /> : null}
      <View style={styles.pointsBox}>{text ? <Points text={text} color={color} /> : null}</View>
    </PressRow>
  );
}

/** A total under a card: "Formula points 22", "Clean score 11". */
function TotalRow({ title, detail, value, color }: { title: string; detail?: string; value: number; color: string }) {
  return (
    <View style={[styles.totalRow, styles.divider]}>
      <View style={styles.text}>
        <Text kind="body" style={type.rowTitle}>{title}</Text>
        {detail ? <Text kind="body" style={type.secondary}>{keepTogether(detail)}</Text> : null}
      </View>
      <Text kind="title" style={[styles.total, { color }]}>{value}</Text>
    </View>
  );
}

/** The everyday formula, per 100 g: points against, points for, and where the total lands. */
function EverydayCard({ clean, openRule }: { clean: CleanResult; openRule: (id: string) => void }) {
  const { rules } = useAppState();
  const e = clean.everyday!;
  const p = e.points;
  const unit = per100(e.kind);
  const nutrients = Object.fromEntries(everydayNutrients(e).map((l) => [l.key, l]));
  const open = () => openRule(rules.clean.everyday.id);
  const fat = e.kind === 'fat';
  const satFat = e.per100.satFatG;
  const share = e.per100.fatG && satFat !== null ? Math.round((100 * satFat) / e.per100.fatG) : 0;
  // A value the record lacks shows as not on file, with no points, never as a zero.
  const known = (value: number | null, points: number) => (value === null ? null : points);
  const rows: { key: string; title: string; detail: string; points: number | null; against: boolean; level?: CleanFinding['level'] | null }[] = [
    fat
      ? {
          key: 'energy',
          title: 'Energy from saturated fat',
          detail: satFat === null ? NOT_ON_FILE : `${Math.round(satFat * 37)} kJ ${unit}`,
          points: known(satFat, p.energy),
          against: true,
        }
      : { key: 'energy', title: 'Calories', detail: nutrients.kcal.detail, points: p.energy, against: true, level: e.levels.kcal },
    { key: 'sugars', title: 'Sugars', detail: nutrients.sugarsG.detail, points: known(e.per100.sugarsG, p.sugars), against: true, level: e.levels.sugarsG },
    fat
      ? { key: 'satFat', title: 'Saturated fat share', detail: satFat === null ? NOT_ON_FILE : `${share}% of the fat`, points: known(satFat, p.satFat), against: true }
      : { key: 'satFat', title: 'Saturated fat', detail: nutrients.satFatG.detail, points: known(satFat, p.satFat), against: true, level: e.levels.satFatG },
    { key: 'salt', title: 'Salt', detail: nutrients.saltG.detail, points: known(e.per100.sodiumMg, p.salt), against: true, level: e.levels.saltG },
    ...(p.sweeteners > 0 ? [{ key: 'sweeteners', title: 'Sweeteners in a drink', detail: 'Counted by the formula too', points: p.sweeteners, against: true }] : []),
    { key: 'fiber', title: 'Fiber', detail: `${grams(e.per100.fiberG)} ${unit}`, points: p.fiber, against: false },
    {
      key: 'protein',
      title: 'Protein',
      detail: p.proteinCounts ? `${grams(e.per100.proteinG)} ${unit}` : 'Not counted with this many points against',
      points: p.proteinCounts ? p.protein : 0,
      against: false,
    },
    ...(p.fvl > 0 ? [{ key: 'fvl', title: 'Fruit, vegetables or legumes', detail: 'All of it', points: p.fvl, against: false }] : []),
  ];
  return (
    <>
      <LabelRow label="Nutri-Score 2023 formula" aside={unit.replace('per ', 'Per ')} style={styles.labelRow} />
      <Card style={styles.card}>
        {rows.map((r, i) => (
          <FormulaRow key={r.key} first={i === 0} title={r.title} detail={r.detail} points={r.points} against={r.against} level={r.level} onPress={open} />
        ))}
        <TotalRow title="Formula points" detail="Lower is better" value={p.total} color={colors.text} />
        <TotalRow title="On 0 to 100" detail="Before the ingredient rules" value={e.base} color={bandColor[bandFor(e.base)]} />
      </Card>
    </>
  );
}

function CleanTab({ scored }: { scored: ScoredProduct }) {
  const { rules } = useAppState();
  const { product, clean } = scored;
  const openRule = (id: string) => nav.push({ pathname: '/rule/[id]', params: { id, code: product.code } });
  const everyday = clean.everyday !== null;
  const standard = clean.findings.filter((f) => f.rule.applies !== 'opt-in');
  const additives = standard.filter((f) => f.rule.group === 'additives');
  const additivesFound = additives.filter((f) => f.status === 'deducts');
  const rows: {
    key: string;
    title: string;
    detail: string;
    points: number;
    level?: CleanFinding['level'];
    mine?: boolean;
    rule?: string;
  }[] = [];

  for (const f of standard) {
    if (f.rule.group === 'additives') {
      if (f === additives[0] && additivesFound.length === 0) {
        const unknown = additives.some((a) => a.status === 'unknown');
        rows.push({
          key: 'additives',
          title: 'Dyes and additives',
          detail: unknown ? 'No ingredient list on record' : 'None of the flagged ones',
          points: 0,
        });
      }
      if (f.status !== 'deducts') continue;
    }
    rows.push({
      key: f.rule.id,
      title: f.rule.title,
      detail: breakdownLine(f, product.category),
      points: f.yourPoints,
      level: f.rule.kind === 'nutrient' && f.amount !== undefined ? f.level : undefined,
      rule: f.rule.id,
    });
  }
  for (const f of clean.findings.filter((x) => x.rule.applies === 'opt-in' && x.yourPoints > 0)) {
    rows.push({
      key: f.rule.id,
      title: f.rule.title,
      detail: breakdownLine(f, product.category),
      points: f.yourPoints,
      mine: true,
      rule: f.rule.id,
    });
  }

  const diff = clean.score - clean.yourScore;
  const basis = everyday
    ? 'Everyday foods are scored per 100 g with the published Nutri-Score 2023 formula. Low, medium and high follow the UK’s front-of-pack cut-offs.'
    : "Sugar, fat and sodium use FDA's proposed package-front cut-offs.";
  const note =
    diff === 0
      ? `${basis} ${clean.findings.some((f) => f.rule.applies === 'switchable' && f.yourPoints === 0 && f.standardPoints > 0) ? 'You switched a rule off in your avoid list, so this is your own score.' : 'Your avoid list is off.'}`
      : `${basis} Your avoid list takes ${diff} off; the standard score is ${clean.score}.`;

  return (
    <>
      {everyday ? <EverydayCard clean={clean} openRule={openRule} /> : null}
      <LabelRow
        label={everyday ? 'Then the ingredients' : 'Starts at 100'}
        aside={everyday ? `From ${clean.everyday!.base}` : 'Per serving'}
        style={styles.labelRow}
      />
      <Card style={styles.card}>
        {rows.map((r, i) => (
          <BreakdownRow
            key={r.key}
            first={i === 0}
            title={r.title}
            detail={r.detail}
            points={r.points}
            level={r.level}
            mine={r.mine}
            onPress={r.rule ? () => openRule(r.rule!) : undefined}
          />
        ))}
        <View style={[styles.totalRow, styles.divider]}>
          <Text kind="body" style={[type.rowTitle, styles.text]}>{diff ? 'Your Clean score' : 'Clean score'}</Text>
          <Text kind="title" style={[styles.total, { color: bandColor[clean.yourBand] }]}>{clean.yourScore}</Text>
        </View>
      </Card>
      <Text kind="body" style={[type.secondary, styles.note]}>{note}</Text>
      {everyday && rules.clean.everyday.note ? (
        <Text kind="body" style={[type.secondary, styles.note]} testID="trademark-note">
          {rules.clean.everyday.note}
        </Text>
      ) : null}
    </>
  );
}

function PartRow({
  title,
  detail,
  got,
  of,
  color,
  first,
}: {
  title: string;
  detail: string;
  got: number;
  of: number;
  color: string;
  first: boolean;
}) {
  return (
    <View
      style={[styles.part, !first && styles.divider]}
      accessible
      accessibilityLabel={`${title}. ${detail}. ${Math.round(got)} of ${of} points`}
    >
      <View style={styles.partHead}>
        <View style={styles.text}>
          <Text kind="body" style={type.rowTitle}>{title}</Text>
          <Text kind="body" style={type.secondary}>{keepTogether(detail)}</Text>
        </View>
        <Text kind="body" style={styles.partPoints}>
          {Math.round(got)}
          <Text kind="body" style={{ color: colors.muted }}> / {of}</Text>
        </Text>
      </View>
      <View style={{ marginTop: 10 }}>
        <Bar fraction={got / of} color={color} />
      </View>
    </View>
  );
}

function GainsTab({ scored }: { scored: ScoredProduct }) {
  const { rules } = useAppState();
  const { product, gains } = scored;
  const parts = rules.gains.parts;
  const color = bandColor[gains.band];
  const main = gains.sources[0];
  const qualityText = gains.quality >= 1 ? 'all of it counts' : `${Math.round(gains.quality * 100)} percent counts`;
  const per100 = Math.round(gains.proteinPer100Kcal * 10) / 10;
  const scale =
    product.category === 'bar'
      ? rules.gains.categoryScale.bar
      : product.category === 'powder'
        ? rules.gains.categoryScale.powder
        : null;
  return (
    <>
      <LabelRow label="Three parts" aside="Per serving" style={styles.labelRow} />
      <Card style={styles.card}>
        <PartRow
          first
          title="Protein per 100 kcal"
          detail={`${grams(per100)}, ${qualityText}`}
          got={gains.points.density}
          of={parts.density.points}
          color={color}
        />
        <PartRow
          first={false}
          title="Protein per serving"
          detail={`${grams(product.proteinG)} ${perServing(product.category)}`}
          got={gains.points.perServing}
          of={parts.perServing.points}
          color={color}
        />
        <PartRow
          first={false}
          title="Leucine, estimated"
          detail={`About ${amount(gains.leucineG, 'g')}${main ? `, from ${sourceName(main)}` : ''}`}
          got={gains.points.leucine}
          of={parts.leucine.points}
          color={color}
        />
      </Card>
      <Card style={styles.cardGap}>
        <View style={styles.scaleRow}>
          <View style={styles.text}>
            <Text kind="body" style={type.rowTitle}>On one scale</Text>
            <Text kind="body" style={type.secondary}>
              {sourcesTitle(gains.sources)}: quality {gains.quality.toFixed(1)}
            </Text>
          </View>
          <Text kind="body" style={styles.partPoints}>
            {Math.round(gains.raw)}
            <Text kind="body" style={{ color: colors.muted }}> / 100</Text>
          </Text>
        </View>
        <View style={[styles.totalRow, styles.divider]}>
          <View style={styles.text}>
            <Text kind="body" style={type.rowTitle}>{scale ? `Against other ${product.category}s` : 'Gains score'}</Text>
            <Text kind="body" style={type.secondary}>
              {gains.capped
                ? `Capped at ${rules.gains.spikingCap}: lists free amino acids`
                : comparedWith(product.category, scale?.fullAt ?? 100)}
            </Text>
          </View>
          <Text kind="title" style={[styles.total, { color }]}>{gains.score}</Text>
        </View>
      </Card>
    </>
  );
}

export default function HowScoreWorks() {
  const { code, tab: initial } = useLocalSearchParams<{ code: string; tab?: Tab }>();
  const scored = useScoredProduct(code);
  const { rules } = useAppState();
  const [tab, setTab] = useState<Tab>(initial === 'gains' ? 'gains' : 'clean');
  if (!scored) return null;

  return (
    <Sheet label="How this score works" fill testID="how-sheet">
      <SheetHead title="How this score works" />
      <Segmented tab={tab} onChange={setTab} clean={scored.clean.yourScore} gains={scored.gains.score} />
      {tab === 'clean' ? <CleanTab scored={scored} /> : <GainsTab scored={scored} />}
      <Card style={styles.links}>
        <PressRow first role="link" onPress={() => nav.push('/methodology')} testID="read-method">
          <Icon name="book" size={18} color={colors.muted} />
          <NameAndDetail name="Read the full method" detail={`v${methodVersion(rules)}`} />
          <Chevron />
        </PressRow>
        <PressRow onPress={() => nav.push({ pathname: '/report', params: { code } })} testID="report-link">
          <Icon name="flag" size={18} color={colors.muted} />
          <NameAndDetail name="Something look wrong?" detail="Report it" />
          <Chevron />
        </PressRow>
      </Card>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  segmented: {
    marginTop: 16,
    flexDirection: 'row',
    gap: 4,
    padding: 4,
    borderRadius: 999,
    backgroundColor: colors.surface,
  },
  seg: {
    flex: 1,
    height: 36,
    borderRadius: 999,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  segText: { fontFamily: fonts.manrope800, fontSize: 14, fontVariant: ['tabular-nums'] },
  labelRow: { marginTop: 18 },
  card: { marginTop: 8 },
  cardGap: { marginTop: 10 },
  links: { marginTop: 14 },
  text: { flex: 1, minWidth: 0 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  // At least 34 wide, so the points line up; wider when the text size needs it, so "-10" stays whole.
  pointsBox: { minWidth: 34, alignItems: 'flex-end' },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  totalRow: { minHeight: 60, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  scaleRow: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  total: { ...unbounded(22), fontVariant: ['tabular-nums'] },
  note: { marginTop: 10, lineHeight: 19 },
  part: { paddingTop: 12, paddingBottom: 14 },
  partHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  partPoints: { fontFamily: fonts.manrope800, fontSize: 15, color: colors.text, fontVariant: ['tabular-nums'] },
});
