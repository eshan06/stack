/** The pieces the legal pages share (approved M6 boards 13a to 13e). */
import { type Href } from 'expo-router';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { LegalTone, ShortPoint } from '../../core/legal';
import { Row } from '../../ui/components';
import { Chevron, Dot, PressRow } from '../../ui/parts';
import { colors, fonts, pillBox, tint, type, unbounded } from '../../ui/theme';
import { LegalTint, TONES } from './LegalIcon';
import { nav } from '../../ui/nav';
import { Text } from '../../ui/Text';

/** Where a question row opens: its own page, or its full answer. */
export function topicHref(id: string, page?: 'what-leaves' | 'scores'): Href {
  return `/legal/${page ?? id}` as Href;
}

/** A page's heading and its one-line answer, as 13d and 13e start. */
export function LegalHeading({ title, lede }: { title: string; lede: string }) {
  return (
    <>
      <Text kind="title" style={styles.heading} accessibilityRole="header">
        {title}
      </Text>
      <Text kind="body" style={[type.body, styles.lede]}>{lede}</Text>
    </>
  );
}

/** "THE SHORT VERSION": three points on a Sage tint. */
export function ShortVersion({ points }: { points: ShortPoint[] }) {
  return (
    <View style={styles.short}>
      <Text kind="label" style={[type.label, { color: colors.good }]}>THE SHORT VERSION</Text>
      {points.map((p) => (
        <View key={p.text} style={styles.shortRow}>
          <LegalTint glyph={p.icon} color={TONES[p.tone]} alpha={0.16} size={32} iconSize={16} strokeWidth={2.2} />
          <Text kind="body" style={styles.shortText}>{p.text}</Text>
        </View>
      ))}
    </View>
  );
}

/** A question and its one-line answer; opens the full answer. */
export function QuestionRow({ question, answer, href, first, testID }: { question: string; answer: string; href: Href; first?: boolean; testID?: string }) {
  return (
    <PressRow first={first} height={58} role="link" label={`${question} ${answer}`} onPress={() => nav.push(href)} testID={testID}>
      <View style={styles.text}>
        <Text kind="body" style={type.rowTitle}>{question}</Text>
        <Text kind="body" style={[type.secondary, styles.answer]}>{answer}</Text>
      </View>
      <Chevron />
    </PressRow>
  );
}

/** A row led by a coloured dot, its title on the dot's line (13d and 13e). */
export function DotRow({
  tone,
  title,
  body,
  bodyLineHeight = 18,
  first,
  children,
}: {
  tone: LegalTone;
  title: string;
  body: string;
  bodyLineHeight?: number;
  first?: boolean;
  children?: ReactNode;
}) {
  return (
    <Row first={first} style={styles.dotRow} height={0}>
      <Dot color={TONES[tone]} size={8} />
      <View style={[styles.text, styles.dotText]}>
        <Text kind="body" style={type.rowTitle}>{title}</Text>
        <Text kind="body" style={[type.secondary, styles.answer, { lineHeight: bodyLineHeight }]}>{body}</Text>
        {children}
      </View>
    </Row>
  );
}

/** A small grey label: "To: PostHog, Sentry". */
export function Chip({ text }: { text: string }) {
  return (
    <View style={styles.chip}>
      <Text kind="body" style={styles.chipText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  heading: { ...unbounded(20, 25, -0.4), color: colors.text },
  lede: { marginTop: 8 },
  short: { borderRadius: 20, backgroundColor: tint(colors.good, 0.1), paddingVertical: 14, paddingHorizontal: 16, gap: 10 },
  shortRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  shortText: { flex: 1, minWidth: 0, paddingTop: 6, fontFamily: fonts.manrope700, fontSize: 14, lineHeight: 20, color: colors.text },
  text: { flex: 1, minWidth: 0 },
  answer: { marginTop: 2 },
  dotRow: { alignItems: 'flex-start' },
  // The dot sits on the title's first line, as the board pulls the text up beside it.
  dotText: { marginTop: -5 },
  chip: { ...pillBox(22, { fontSize: 12 }), paddingHorizontal: 8, borderRadius: 999, backgroundColor: colors.surface2, justifyContent: 'center' },
  // The board's chip text, a step brighter than Muted so it reads on Surface 2.
  chipText: { fontFamily: fonts.manrope700, fontSize: 12, color: colors.soft },
});
