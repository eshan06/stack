/**
 * How we score (approved design 8): the public method in the app, built from the same rules
 * and the same document model as docs/methodology.md. Versioned; both scores rule by rule
 * with points, evidence and sources, then the avoid list, where data comes from and the
 * change log. Each rule opens its detail with every source.
 */
import { useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { useAnimatedRef, type AnimatedRef } from 'react-native-reanimated';
import type Animated from 'react-native-reanimated';

import { buildMethodology, type MethodRule } from '../core/methodology';
import { useAppState } from '../data/AppState';
import { Card } from '../ui/components';
import { Icon } from '../ui/Icon';
import { Page } from '../ui/Page';
import { Chevron, GradeMini, LabelRow, PressRow } from '../ui/parts';
import { colors, fonts, type } from '../ui/theme';
import { nav } from '../ui/nav';

function RuleRow({ rule, first, grade }: { rule: MethodRule; first: boolean; grade: boolean }) {
  return (
    <PressRow
      first={first}
      height={58}
      onPress={() => nav.push({ pathname: '/rule/[id]', params: { id: rule.id } })}
      testID={`method-${rule.id}`}
    >
      <View style={styles.text}>
        <Text style={type.rowTitle}>{rule.title}</Text>
        <Text style={type.secondary}>{rule.sub}</Text>
      </View>
      {grade ? <GradeMini grade={rule.grade} /> : null}
      <Text style={styles.points}>{rule.points}</Text>
      <Chevron />
    </PressRow>
  );
}

export default function Methodology() {
  const { rules } = useAppState();
  const { at } = useLocalSearchParams<{ at?: string }>();
  const method = useMemo(() => buildMethodology(rules), [rules]);
  const scrollRef: AnimatedRef<Animated.ScrollView> = useAnimatedRef();

  return (
    <Page title="How we score" back="Back" scrollRef={scrollRef} testID="methodology">
      <View style={styles.meta}>
        <View style={styles.versionPill}>
          <Text style={styles.versionText}>Method {method.version}</Text>
        </View>
        <Text style={type.secondary}>Rules updated {method.updated}</Text>
      </View>
      <Text style={[type.body, styles.intro]}>{method.intro}</Text>

      {method.sections.map((section) => (
        <View key={section.id}>
          <LabelRow label={section.label} aside={section.aside} style={styles.section} />
          {section.intro ? <Text style={[type.secondary, styles.sectionIntro]}>{section.intro}</Text> : null}
          <Card style={styles.card}>
            {section.rules.map((r, i) => (
              <RuleRow key={r.id} rule={r} first={i === 0} grade={section.id === 'clean' || section.id === 'everyday' || section.id === 'avoid'} />
            ))}
          </Card>
        </View>
      ))}

      <LabelRow label={method.safety.label} aside={method.safety.aside} style={styles.section} />
      <Text style={[type.secondary, styles.sectionIntro]}>{method.safety.intro}</Text>
      <Card style={styles.card}>
        {method.safety.checks.map((c, i) => (
          <PressRow
            key={c.id}
            first={i === 0}
            height={58}
            onPress={() => nav.push({ pathname: '/check/[id]', params: { id: c.id } })}
            testID={`method-check-${c.id}`}
          >
            <View style={styles.text}>
              <Text style={type.rowTitle}>{c.title}</Text>
              <Text style={type.secondary}>{c.sub}</Text>
            </View>
            <Chevron />
          </PressRow>
        ))}
      </Card>

      <View
        onLayout={(e) => {
          if (at === 'weeks') scrollRef.current?.scrollTo({ y: e.nativeEvent.layout.y - 8, animated: false });
        }}
      >
        <Text style={[type.label, styles.section]}>{method.weeks.label.toUpperCase()}</Text>
        <Card style={styles.card}>
          {method.weeks.items.map((w, i) => (
            <View key={w.title} style={[styles.changeRow, i > 0 && styles.divider]} testID={`method-week-${i}`}>
              <Text style={type.rowTitle}>{w.title}</Text>
              <Text style={[type.secondary, styles.dataBody]}>{w.body}</Text>
            </View>
          ))}
        </Card>
      </View>

      <Text style={[type.label, styles.section]}>READING A SCORE</Text>
      <Card style={styles.card}>
        {method.bands.map((b, i) => (
          <View key={b.range} style={[styles.bandRow, i > 0 && styles.divider]}>
            <View style={[styles.bandDot, { backgroundColor: [colors.good, colors.caution, colors.bad][i] }]} />
            <Text style={[type.rowTitle, styles.bandRange]}>{b.range}</Text>
            <Text style={[type.secondary, styles.text]}>{b.meaning}</Text>
          </View>
        ))}
      </Card>

      <View
        onLayout={(e) => {
          if (at === 'data') scrollRef.current?.scrollTo({ y: e.nativeEvent.layout.y - 8, animated: false });
        }}
      >
        <Text style={[type.label, styles.section]}>WHERE THE DATA COMES FROM</Text>
        <Card style={styles.card}>
          {method.data.map((d, i) => (
            <PressRow
              key={d.url}
              first={i === 0}
              role="link"
              onPress={() => void Linking.openURL(d.url)}
              style={styles.dataRow}
            >
              <View style={styles.text}>
                <Text style={type.rowTitle}>{d.title}</Text>
                <Text style={[type.secondary, styles.dataBody]}>{d.body}</Text>
              </View>
              <Icon name="external" size={16} color={colors.muted} />
            </PressRow>
          ))}
        </Card>
      </View>

      <Text style={[type.label, styles.section]}>CHANGES</Text>
      <Card style={styles.card}>
        {method.changes.map((c, i) => (
          <View key={c.version} style={[styles.changeRow, i > 0 && styles.divider]}>
            <Text style={type.rowTitle}>
              {c.version} <Text style={type.secondary}>· {c.date}</Text>
            </Text>
            <Text style={[type.secondary, styles.dataBody]}>{c.summary}</Text>
          </View>
        ))}
      </Card>
      <Text style={[type.secondary, styles.footer]}>
        Something look wrong? Report it from any result. Fixes show up here.
      </Text>
    </Page>
  );
}

const styles = StyleSheet.create({
  text: { flex: 1, minWidth: 0 },
  meta: { marginTop: 10, flexDirection: 'row', alignItems: 'center', gap: 10 },
  versionPill: {
    height: 26,
    paddingHorizontal: 10,
    borderRadius: 999,
    backgroundColor: colors.surface2,
    justifyContent: 'center',
  },
  versionText: { fontFamily: fonts.manrope800, fontSize: 12, color: colors.text },
  intro: { marginTop: 12 },
  section: { marginTop: 20 },
  sectionIntro: { marginTop: 6, lineHeight: 19 },
  card: { marginTop: 8 },
  points: {
    width: 52,
    textAlign: 'right',
    fontFamily: fonts.manrope800,
    fontSize: 14,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  bandRow: { minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12 },
  bandDot: { width: 10, height: 10, borderRadius: 999 },
  bandRange: { width: 84, fontVariant: ['tabular-nums'] },
  dataRow: { paddingVertical: 12 },
  dataBody: { marginTop: 2, lineHeight: 18 },
  changeRow: { paddingVertical: 12 },
  footer: { marginTop: 14, lineHeight: 19 },
});
