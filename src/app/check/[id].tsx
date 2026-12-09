/**
 * Safety check detail (approved designs 6a to 6f): a sheet over the supplement result with the
 * status, the lines on this label that decided it, how we rate it and the sources, each a link.
 * Opened without a label (from the method) it explains the check alone.
 */
import { useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { buildMethodology } from '../../core/methodology';
import type { SafetyCheck, LabelLine, CaffeineMeter } from '../../core/safety';
import type { Source } from '../../core/rules';
import { useAppState } from '../../data/AppState';
import { SourceRow, StatusBadge, StatusIcon, statusColor } from '../../features/supplement/SafetyParts';
import { useSupplement } from '../../features/supplement/useSupplement';
import { Card, IconButton, PillButton } from '../../ui/components';
import { Icon } from '../../ui/Icon';
import { Dot, PressRow } from '../../ui/parts';
import { Sheet, sheetType } from '../../ui/Sheet';
import { colors, fonts, type, unbounded } from '../../ui/theme';
import { nav } from '../../ui/nav';
import { Text, useAccessibilityText } from '../../ui/Text';

const TONE = { pass: colors.good, caution: colors.caution, fail: colors.bad } as const;

function Section({ label, aside, first }: { label: string; aside?: string; first?: boolean }) {
  const big = useAccessibilityText();
  return (
    <View style={[styles.section, big && styles.sectionWrap, first && { marginTop: 16 }]}>
      <Text kind="label" style={type.label}>{label}</Text>
      {aside ? <Text kind="body" style={[type.secondary, styles.aside]}>{aside}</Text> : null}
    </View>
  );
}

/** `mark`: a passing line gets a check, except when the whole check passed and its badge says so. */
function Line({ line, first, link, mark = true }: { line: LabelLine; first: boolean; link?: Source; mark?: boolean }) {
  const lead = line.tone === 'fail' && !line.value ? <Dot color={colors.bad} /> : null;
  const right = line.value ? (
    <Text kind="body" style={[styles.value, line.tone && line.tone !== 'pass' ? { color: TONE[line.tone] } : null]}>{line.value}</Text>
  ) : link ? (
    <Icon name="external" size={16} color={colors.muted} />
  ) : line.tone === 'pass' && mark ? (
    <Icon name="check" size={18} color={colors.good} strokeWidth={2.8} />
  ) : null;
  return (
    <PressRow
      first={first}
      height={line.detail ? 58 : 44}
      role={link ? 'link' : undefined}
      onPress={link ? () => void Linking.openURL(link.url) : undefined}
      label={[line.title, line.detail, line.value].filter(Boolean).join('. ')}
    >
      {lead}
      <View style={styles.text}>
        <Text kind="body" style={type.rowTitle}>{line.title}</Text>
        {line.detail ? <Text kind="body" style={type.secondary}>{line.detail}</Text> : null}
      </View>
      {right}
    </PressRow>
  );
}

function Step({ n, title, detail, first }: { n: number; title: string; detail: string; first: boolean }) {
  return (
    <PressRow first={first} height={58}>
      <View style={styles.stepNum}>
        <Text kind="chart" style={styles.stepNumText}>{n}</Text>
      </View>
      <View style={styles.text}>
        <Text kind="body" style={type.rowTitle}>{title}</Text>
        {detail ? <Text kind="body" style={type.secondary}>{detail}</Text> : null}
      </View>
    </PressRow>
  );
}

/** FDA's 400 mg a day as the end of the scale, with the 300 mg pass line marked. */
function Meter({ meter, color, servingWord }: { meter: CaffeineMeter; color: string; servingWord: string }) {
  const max = meter.failAtMg / 0.8;
  const pct = (mg: number) => `${Math.min(100, (mg / max) * 100)}%` as const;
  const extra = meter.unknown > 0 ? `, plus ${meter.unknown} with no amount` : '';
  // The scale's numbers are drawn on the meter: they grow a little with the text size, stay on one
  // line, and the scale gets the height they need.
  const big = useAccessibilityText();
  return (
    <View style={styles.meter}>
      <View style={styles.meterHead}>
        <Text kind="display" style={[styles.meterMg, { color }]}>{meter.mg} mg</Text>
        <Text kind="body" style={[type.secondary, styles.meterSub]}>
          a {servingWord}
          {extra}
        </Text>
      </View>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={`${meter.mg} milligrams${extra}. FDA's daily figure is ${meter.failAtMg} milligrams`}
        style={styles.track}
      >
        <View style={[styles.fill, { width: pct(meter.mg), backgroundColor: color }]} />
        {meter.unknown > 0 ? (
          <View style={[styles.unknown, { left: pct(meter.mg) }]}>
            {Array.from({ length: 4 }, (_, i) => (
              <View key={i} style={[styles.hatch, { backgroundColor: color }]} />
            ))}
          </View>
        ) : null}
        <View style={[styles.tick, { left: pct(meter.passBelowMg), backgroundColor: colors.muted }]} />
        <View style={[styles.tick, { left: pct(meter.failAtMg), backgroundColor: colors.text }]} />
      </View>
      <View style={[styles.scale, big && styles.scaleBig]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Text kind="chart" numberOfLines={1} style={[styles.scaleText, { left: 0 }]}>0</Text>
        <Text kind="chart" numberOfLines={1} style={[styles.scaleText, styles.scaleMid, { left: pct(meter.passBelowMg) }]}>{meter.passBelowMg}</Text>
        <Text
          kind="chart"
          numberOfLines={1}
          style={[styles.scaleText, styles.scaleMid, { left: pct(meter.failAtMg), color: colors.text }, big ? styles.scaleWideBig : styles.scaleWide]}
        >
          {meter.failAtMg} a day
        </Text>
      </View>
    </View>
  );
}

function Sources({ sources, label, aside }: { sources: Source[]; label?: string; aside?: string }) {
  if (sources.length === 0) return null;
  return (
    <>
      <Section label={label ?? (sources.length === 1 ? 'SOURCE' : 'SOURCES')} aside={aside} />
      <Card style={styles.card}>
        {sources.map((s, i) => (
          <SourceRow key={s.url} source={s} first={i === 0} testID={`source-${i}`} />
        ))}
      </Card>
    </>
  );
}

function ReportLink({ code }: { code: string | null }) {
  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => nav.push({ pathname: '/report', params: code ? { code } : {} })}
      style={styles.report}
      testID="report-check"
    >
      <Icon name="flag" size={14} color={colors.muted} strokeWidth={2.2} />
      <Text kind="body" style={type.secondary}>
        Something look wrong? <Text kind="body" style={styles.reportLink}>Report it</Text>
      </Text>
    </Pressable>
  );
}

function CheckBody({ check, labelRef, servingWord, code }: { check: SafetyCheck; labelRef: string; servingWord: string; code: string | null }) {
  const lines = (
    <Card style={styles.card}>
      {check.lines.map((l, i) => (
        <Line key={`${l.title}-${i}`} line={l} first={i === 0} mark={check.status !== 'pass'} />
      ))}
    </Card>
  );
  const shownLinks = new Set(check.links.map((l) => l.url));
  const sources = check.sources.filter((s) => !shownLinks.has(s.url));

  if (check.id === 'heavyMetals') {
    const linkFor = (l: LabelLine) => check.links.find((s) => s.title === l.title);
    return (
      <>
        {check.note ? <Text kind="body" style={[styles.why, styles.lead]}>{check.note}</Text> : null}
        <Section label={check.status === 'published' ? 'PUBLISHED RESULTS' : 'WHERE WE LOOK'} />
        <Card style={styles.card}>
          {check.lines.map((l, i) => (
            <Line key={`${l.title}-${i}`} line={l} first={i === 0} link={linkFor(l)} />
          ))}
        </Card>
        {check.steps?.length ? (
          <>
            <Section label="WANT TO KNOW?" />
            <Text kind="body" style={styles.muted}>{check.steps[0].title}</Text>
          </>
        ) : null}
        <Section label="HOW WE RATE IT" />
        <Text kind="body" style={styles.muted}>{check.why}</Text>
        <Sources sources={sources} />
        <ReportLink code={code} />
      </>
    );
  }

  const failed = check.status === 'fail' || check.status === 'none';
  return (
    <>
      {check.meter ? <Meter meter={check.meter} color={statusColor(check.status)} servingWord={servingWord} /> : null}
      <Section label="ON THIS LABEL" aside={labelRef} first={!check.meter} />
      {lines}
      {check.id === 'certification' && check.status === 'pass' && check.note ? <Text kind="body" style={styles.muted}>{check.note}</Text> : null}
      {check.authority ? (
        <>
          <Section label="WHAT FDA SAYS" />
          <Text kind="body" style={styles.why}>{check.authority}</Text>
        </>
      ) : null}
      {check.steps?.length ? (
        <>
          <Section label="CHECK YOUR LOT" />
          <Card style={styles.card}>
            {check.steps.map((s, i) => (
              <Step key={s.title} n={i + 1} title={s.title} detail={s.detail} first={i === 0} />
            ))}
          </Card>
          {check.links.map((l) => (
            <PillButton
              key={l.url}
              label={l.title}
              iconAfter="external"
              role="link"
              onPress={() => void Linking.openURL(l.url)}
              style={styles.pill}
              testID="search-program"
            />
          ))}
        </>
      ) : null}
      {!check.steps?.length && check.links.length > 0 ? (
        <Sources sources={check.links} label="CHECK ANYWAY" aside={check.note} />
      ) : null}
      <Section label="HOW WE RATE IT" />
      <Text kind="body" style={styles.why}>{check.why}</Text>
      <Sources sources={sources} />
      {failed ? <ReportLink code={code} /> : null}
    </>
  );
}

export default function CheckDetail() {
  const { id, key } = useLocalSearchParams<{ id: string; key?: string }>();
  const { rules } = useAppState();
  const result = useSupplement(key);
  const method = useMemo(() => buildMethodology(rules).safety.checks.find((c) => c.id === id), [rules, id]);
  const check = result?.card.checks.find((c) => c.id === id);
  if (!method) return null;

  const status = check?.status;
  return (
    <Sheet label={method.title} testID="check-sheet">
      <View style={styles.head}>
        {status ? <StatusIcon status={status} size={44} iconSize={22} /> : null}
        <View style={styles.text}>
          <Text kind="title" style={sheetType.title} accessibilityRole="header">
            {method.title}
          </Text>
          {status ? (
            <View style={styles.badge}>
              <StatusBadge status={status} />
            </View>
          ) : (
            <Text kind="body" style={[type.secondary, { marginTop: 4 }]}>{method.sub}</Text>
          )}
        </View>
        <IconButton icon="close" label="Close" size={40} iconSize={18} strokeWidth={2.2} onPress={() => nav.back()} testID="sheet-close" />
      </View>

      {check && result ? (
        <CheckBody
          check={check}
          labelRef={result.card.labelRef}
          servingWord={result.entry.label.servingWord}
          code={result.entry.label.code}
        />
      ) : (
        <>
          <Section label="HOW WE RATE IT" />
          <Text kind="body" style={styles.why}>{method.body}</Text>
          <Sources sources={method.sources} />
        </>
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  head: { marginTop: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
  text: { flex: 1, minWidth: 0 },
  badge: { marginTop: 6, flexDirection: 'row' },
  section: { marginTop: 18, flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 },
  // At the accessibility sizes the note goes under a label too long to share its line.
  sectionWrap: { flexWrap: 'wrap' },
  aside: { fontSize: 12, flexShrink: 1, textAlign: 'right' },
  card: { marginTop: 8 },
  value: { fontFamily: fonts.manrope800, fontSize: 14, color: colors.text, fontVariant: ['tabular-nums'] },
  why: { marginTop: 8, fontFamily: fonts.manrope600, fontSize: 14, lineHeight: 20, color: colors.text },
  lead: { marginTop: 16, fontSize: 15, lineHeight: 22 },
  muted: { marginTop: 8, fontFamily: fonts.manrope600, fontSize: 14, lineHeight: 20, color: colors.muted },
  stepNum: { width: 28, height: 28, borderRadius: 999, backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' },
  stepNumText: { fontFamily: fonts.manrope800, fontSize: 13, color: colors.text, fontVariant: ['tabular-nums'] },
  pill: { marginTop: 14 },
  report: { marginTop: 14, flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 4 },
  reportLink: { color: colors.text, fontFamily: fonts.manrope800 },
  meter: { marginTop: 16 },
  meterHead: { flexDirection: 'row', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' },
  meterMg: { ...unbounded(34, 40, -1), fontVariant: ['tabular-nums'] },
  meterSub: { flexShrink: 1 },
  track: { marginTop: 12, height: 8, borderRadius: 999, backgroundColor: colors.line },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: 999 },
  unknown: { position: 'absolute', top: 0, bottom: 0, width: 22, flexDirection: 'row', gap: 3, overflow: 'hidden' },
  hatch: { width: 3, height: 14, marginTop: -3, opacity: 0.75, transform: [{ rotate: '45deg' }] },
  tick: { position: 'absolute', top: -4, width: 2, height: 16, marginLeft: -1 },
  scale: { marginTop: 6, height: 16 },
  // 12 grown by the chart cap (1.35) on its line.
  scaleBig: { height: 24 },
  scaleText: { position: 'absolute', fontFamily: fonts.manrope700, fontSize: 12, color: colors.muted, fontVariant: ['tabular-nums'] },
  scaleMid: { width: 40, marginLeft: -20, textAlign: 'center' },
  scaleWide: { width: 70, marginLeft: -35 },
  scaleWideBig: { width: 90, marginLeft: -45 },
});
