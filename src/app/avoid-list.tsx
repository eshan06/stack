/**
 * Avoid list (approved design 7): opt-in picks, all off by default, each with its evidence
 * grade. Each pick takes points off this user's own Clean score, never the standard one.
 * The sweetener rule from the standard score can be switched off here too. Device only.
 */
import { Pressable, StyleSheet, View } from 'react-native';

import type { CleanRule } from '../core/rules';
import { useAppState } from '../data/AppState';
import { Card } from '../ui/components';
import { Page } from '../ui/Page';
import { GradeMini, Toggle } from '../ui/parts';
import { colors, fonts, type } from '../ui/theme';
import { nav } from '../ui/nav';
import { Text } from '../ui/Text';

function AvoidRow({ rule, first }: { rule: CleanRule; first: boolean }) {
  const { isAvoiding, setAvoid } = useAppState();
  const on = isAvoiding(rule);
  const title = rule.avoid?.title ?? rule.title;
  return (
    <View style={[styles.row, !first && styles.divider]}>
      <Pressable
        accessibilityRole="button"
        accessibilityHint="Opens why it is on the list and its sources"
        onPress={() => nav.push({ pathname: '/rule/[id]', params: { id: rule.id } })}
        style={({ pressed }) => [styles.text, pressed && { opacity: 0.6 }]}
        testID={`avoid-info-${rule.id}`}
      >
        <Text kind="body" style={type.rowTitle}>{title}</Text>
        <Text kind="body" style={[type.secondary, styles.detail]}>{rule.avoid?.detail}</Text>
        <View style={styles.grade}>
          <GradeMini grade={rule.evidence.grade} />
          <Text kind="body" style={styles.gradeText}>{rule.evidence.label}</Text>
        </View>
      </Pressable>
      <View style={styles.toggle}>
        <Toggle value={on} onChange={(v) => setAvoid(rule, v)} label={title} testID={`avoid-${rule.id}`} />
      </View>
    </View>
  );
}

export default function AvoidList() {
  const { rules } = useAppState();
  const picks = rules.clean.rules.filter((r) => r.applies === 'opt-in');
  const switchable = rules.clean.rules.filter((r) => r.applies === 'switchable');
  return (
    <Page title="Avoid list" back="Back" testID="avoid-list">
      <Text kind="body" style={[type.body, styles.intro]}>
        All off until you pick. Each pick takes {uniformPoints(picks)} off your own Clean score, never the public one.
      </Text>
      <Text kind="label" style={[type.label, styles.section]}>YOUR PICKS</Text>
      <Card style={styles.card}>
        {picks.map((r, i) => (
          <AvoidRow key={r.id} rule={r} first={i === 0} />
        ))}
      </Card>
      {switchable.length > 0 ? (
        <>
          <Text kind="label" style={[type.label, styles.section]}>IN THE STANDARD SCORE</Text>
          <Card style={styles.card}>
            {switchable.map((r, i) => (
              <AvoidRow key={r.id} rule={r} first={i === 0} />
            ))}
          </Card>
        </>
      ) : null}
    </Page>
  );
}

/** "5 points" when every pick costs the same, else "points". */
function uniformPoints(rules: CleanRule[]): string {
  const points = new Set(rules.map((r) => (r.kind === 'nutrient' ? r.points.high : r.points)));
  return points.size === 1 ? `${[...points][0]} points` : 'points';
}

const styles = StyleSheet.create({
  intro: { marginTop: 8 },
  section: { marginTop: 20 },
  card: { marginTop: 8 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 14, paddingVertical: 14 },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  text: { flex: 1, minWidth: 0 },
  detail: { marginTop: 2, lineHeight: 18 },
  grade: { marginTop: 8, flexDirection: 'row', alignItems: 'center', gap: 8 },
  gradeText: { fontFamily: fonts.manrope700, fontSize: 12, color: colors.muted },
  toggle: { paddingTop: 2 },
});
