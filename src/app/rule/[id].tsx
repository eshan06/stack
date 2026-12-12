/**
 * Ingredient flag detail (approved design 4): opened from any flag. What is on this label,
 * why we deduct, the evidence grade and the sources, each a link. Opened without a product
 * (from the method or the avoid list) it explains the rule alone.
 */
import { useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { buildMethodology } from '../../core/methodology';
import type { CleanRule, Source } from '../../core/rules';
import { useAppState } from '../../data/AppState';
import { useScoredProduct } from '../../features/result/useProduct';
import { Card, IconButton } from '../../ui/components';
import { findingLine, MINUS } from '../../ui/copy';
import { Icon } from '../../ui/Icon';
import { Dot, GradeMeter, PressRow } from '../../ui/parts';
import { Sheet, sheetType } from '../../ui/Sheet';
import { colors, fonts, pillBox, tint, type } from '../../ui/theme';
import { nav } from '../../ui/nav';
import { Text } from '../../ui/Text';

function host(url: string): string {
  return url
    .replace(/^https:\/\//, '')
    .replace(/^www\./, '')
    .split('/')[0];
}

function SourceRow({ source, first }: { source: Source; first: boolean }) {
  return (
    <PressRow
      first={first}
      height={58}
      role="link"
      label={`${source.title}. Opens ${host(source.url)}`}
      onPress={() => void Linking.openURL(source.url)}
    >
      <View style={styles.text}>
        <Text kind="body" style={type.rowTitle}>{source.title}</Text>
        <Text kind="body" style={type.secondary}>
          {source.detail} · {host(source.url)}
        </Text>
      </View>
      <Icon name="external" size={16} color={colors.muted} />
    </PressRow>
  );
}

function headingFor(rule: CleanRule | undefined): string {
  if (!rule) return 'HOW IT WORKS';
  if (rule.applies === 'opt-in') return "WHY IT'S ON THE LIST";
  return 'WHY WE DEDUCT';
}

export default function RuleDetail() {
  const { id, code } = useLocalSearchParams<{ id: string; code?: string }>();
  const { rules, isAvoiding } = useAppState();
  const scored = useScoredProduct(code);
  // Every rule, Clean or Gains, as the method states it; Clean rules also score this product.
  const method = useMemo(
    () =>
      buildMethodology(rules)
        .sections.flatMap((s) => s.rules)
        .find((r) => r.id === id),
    [rules, id],
  );
  const rule = rules.clean.rules.find((r) => r.id === id);
  if (!method) return null;

  const finding = rule ? scored?.clean.findings.find((f) => f.rule.id === rule.id) : undefined;
  const points = finding ? finding.yourPoints : 0;
  const color = !finding ? colors.muted : points >= 10 ? colors.bad : points > 0 ? colors.caution : colors.muted;
  const productWord = scored?.product.category === 'bar' ? 'this bar' : 'this product';
  const everyday = id === rules.clean.everyday.id ? scored?.clean.everyday : null;
  let sub: string;
  if (everyday) {
    sub = `On ${productWord}: ${everyday.points.total} formula points, ${everyday.base} on 0 to 100`;
  } else if (finding && (finding.status === 'deducts' || finding.status === 'info')) {
    // Ingredient names are written to read mid-sentence ("sucralose", "Red 40").
    sub =
      finding.found.length > 0
        ? `On ${productWord}: ${finding.found.join(', ')}`
        : findingLine(finding, scored!.product.category);
  } else if (finding?.status === 'unknown') {
    sub = `Not on record for ${productWord}`;
  } else if (finding) {
    sub = `None on ${productWord}`;
  } else {
    sub = rule ? rule.pointsText : method.sub;
  }
  const pill = finding ? (points > 0 ? `${MINUS}${points}` : null) : method.points;
  const avoidable = !!rule && rule.applies !== 'always';
  const avoidText =
    rule?.applies === 'switchable'
      ? isAvoiding(rule)
        ? 'Rather not count it? Switch it off in'
        : 'Switched off in your'
      : rule && isAvoiding(rule)
        ? 'You picked this in your'
        : 'Want it counted? Pick it in your';

  return (
    <Sheet label={method.title} testID="rule-sheet">
      <View style={styles.head}>
        <View style={styles.text}>
          <View style={styles.titleRow}>
            <Dot color={color} size={12} />
            <Text kind="title" style={[sheetType.title, styles.title]} accessibilityRole="header">
              {method.title}
            </Text>
            {pill ? (
              <View style={[styles.pill, { backgroundColor: tint(finding ? color : colors.muted, 0.16) }]}>
                <Text kind="body" style={[styles.pillText, { color: finding ? color : colors.muted }]}>{pill}</Text>
              </View>
            ) : null}
          </View>
          <Text kind="body" style={[type.secondary, { marginTop: 6 }]}>{sub}</Text>
        </View>
        <IconButton
          icon="close"
          label="Close"
          size={40}
          iconSize={18}
          strokeWidth={2.2}
          onPress={() => nav.back()}
          testID="sheet-close"
        />
      </View>

      <Text kind="label" style={[type.label, styles.section]}>{headingFor(rule)}</Text>
      <Text kind="body" style={styles.why}>{method.body}</Text>
      {finding?.status === 'info' && rule?.info ? <Text kind="body" style={[type.body, styles.note]}>{rule.info}</Text> : null}
      {method.note ? <Text kind="body" style={[type.body, styles.note]}>{method.note}</Text> : null}

      <Text kind="label" style={[type.label, styles.section]}>EVIDENCE</Text>
      <Card style={styles.evidence}>
        <GradeMeter grade={method.grade} />
        <Text kind="body" style={[type.secondary, styles.evidenceNote]}>{method.evidenceNote}</Text>
      </Card>

      <Text kind="label" style={[type.label, styles.section]}>SOURCES</Text>
      <Card style={styles.card}>
        {method.sources.map((s, i) => (
          <SourceRow key={s.url} source={s} first={i === 0} />
        ))}
      </Card>

      {avoidable ? (
        <Pressable
          accessibilityRole="link"
          onPress={() => nav.push('/avoid-list')}
          style={styles.avoid}
          testID="open-avoid-list"
        >
          <Text kind="body" style={type.secondary}>
            {avoidText} <Text kind="body" style={styles.avoidLink}>Avoid list</Text>
          </Text>
        </Pressable>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  head: { marginTop: 12, flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 },
  text: { flex: 1, minWidth: 0 },
  title: { flexShrink: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 40 },
  pill: { ...pillBox(24, { fontSize: 13 }), paddingHorizontal: 10, borderRadius: 999, justifyContent: 'center' },
  pillText: { fontFamily: fonts.manrope800, fontSize: 13, fontVariant: ['tabular-nums'] },
  section: { marginTop: 20 },
  why: { marginTop: 8, fontFamily: fonts.manrope600, fontSize: 15, lineHeight: 22, color: colors.text },
  note: { marginTop: 8, fontSize: 14, lineHeight: 20 },
  evidence: { marginTop: 8, paddingVertical: 14 },
  evidenceNote: { marginTop: 10, lineHeight: 19 },
  card: { marginTop: 8 },
  avoid: { marginTop: 14, paddingVertical: 4 },
  avoidLink: { color: colors.text, fontFamily: fonts.manrope800 },
});
