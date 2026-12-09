/**
 * The paywall's phone (approved onboarding v2 boards 14a, 14b and 16): Home as it will look,
 * drawn with Home's own parts at the board's 390 wide and scaled into a phone outline whose
 * bottom fades out above the button.
 *
 * What it shows: the person's real stack when they have one (a lapsed plan's paywall), else the
 * stack they described in onboarding, from the estimate's typical products and their swaps (the
 * first paywall). With neither, Home's empty card. A picture only: nothing in it takes a touch or
 * is read out.
 */
import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { numberWord, type Estimate } from '../../core/estimate';
import { perYear, type Kind } from '../../core/onboarding';
import { useAccess } from '../../data/Access';
import { useLog } from '../../data/LogState';
import { rankedSwaps } from '../../data/logView';
import { Card } from '../../ui/components';
import { Swatch } from '../../ui/Swatch';
import { colors, fonts, tint, type } from '../../ui/theme';
import { EmptyStackCard, StackCard } from '../home/HomeParts';
import { TabHeader } from '../stack/parts';
import { dateLine, formOf, stackLine } from '../stack/stackCopy';
import { dollarsAYear } from './answers';
import { KIND_COPY, KindSwatch } from './parts';
import { Text, PictureText } from '../../ui/Text';

/** The board's phone: 236 wide with a 6 px edge, so Home's 390 shows at 224. */
const PHONE_W = 236;
const EDGE = 6;
const SCALE = (PHONE_W - EDGE * 2) / 390;
const INNER_H = 700;
const FADE = 110;

type PreviewRow = { key: string; lead: ReactNode; title: string; detail: string; gain: number };

export function PaywallPhone({ estimate, height }: { estimate: Estimate | null; height: number }) {
  const log = useLog();
  const { workouts } = useAccess();
  const real = log.stack.length > 0;
  const swaps = estimate?.swaps ?? [];

  let card: ReactNode;
  let rows: PreviewRow[] = [];
  let note: string | null = null;
  if (real) {
    card = (
      <StackCard
        average={log.stackScore}
        size={log.stack.length}
        line={log.stackScore.clean === null ? null : stackLine(log.stackScore.clean, log.stack)}
        fix={null}
        onSwap={() => {}}
      />
    );
    rows = rankedSwaps(log.stack)
      .slice(0, 3)
      .map((e) => ({
        key: e.code,
        lead: <Swatch seed={e.row.brand ?? e.code} size="small" form={formOf(e)} />,
        title: e.title,
        detail: `Clean ${e.scores?.clean ?? '?'} to ${e.swap.scores.clean}`,
        gain: e.swap.gain,
      }));
  } else if (estimate && swaps.length > 0) {
    const last = estimate.path[estimate.path.length - 1];
    card = (
      <StackCard
        average={{ n: swaps.length, clean: estimate.path[0], nGains: 0, gains: null }}
        size={swaps.length}
        line={`${numberWord(swaps.length)} ${swaps.length === 1 ? 'swap' : 'swaps'} from ${last}.`}
        fix={null}
        onSwap={() => {}}
      />
    );
    rows = swaps.map((s) => ({
      key: s.kind,
      lead: <KindSwatch kind={s.kind as Kind} />,
      title: KIND_COPY[s.kind as Kind].title,
      detail: `Clean ${s.from} to ${s.to}${s.saving >= 0.01 && workouts ? ` · ${dollarsAYear(perYear(s.saving, workouts))} less a year` : ''}`,
      gain: s.to - s.from,
    }));
    note = estimate.saving >= 0.01 && workouts ? `${dollarsAYear(perYear(estimate.saving, workouts))} less a year` : null;
  } else {
    card = <EmptyStackCard hasScans={log.scans.length > 0} onScan={() => {}} onPick={() => {}} />;
  }

  return (
    <View style={[styles.wrap, { height }]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" testID="paywall-phone">
      <View style={[styles.phone, { height }]}>
        <View style={styles.screen}>
          {/* A picture of Home: its text keeps its size at every system text size, as an image's would. */}
          <PictureText>
            <View style={styles.home}>
              <TabHeader date={dateLine(log.today)} title="Your stack" button={{ icon: 'user', label: 'Profile', onPress: () => {}, testID: 'preview-profile' }} />
              <View style={styles.card}>{card}</View>
              {rows.length > 0 ? (
                <>
                  <View style={styles.labelRow}>
                    <Text kind="label" style={type.label}>SWAPS LINED UP</Text>
                    {note ? <Text kind="body" style={[type.secondary, styles.note]}>{note}</Text> : null}
                  </View>
                  <Card style={styles.rows}>
                    {rows.map((r, i) => (
                      <View key={r.key} style={[styles.row, i > 0 && styles.divider]}>
                        {r.lead}
                        <View style={styles.rowText}>
                          <Text kind="body" style={type.rowTitle} numberOfLines={1}>
                            {r.title}
                          </Text>
                          <Text kind="body" style={[type.secondary, styles.detail]} numberOfLines={1}>
                            {r.detail}
                          </Text>
                        </View>
                        {r.gain > 0 ? <Text kind="body" style={styles.gain}>+{r.gain}</Text> : null}
                      </View>
                    ))}
                  </Card>
                </>
              ) : null}
            </View>
          </PictureText>
        </View>
        <View style={styles.island} />
      </View>
      <LinearGradient pointerEvents="none" colors={[tint(colors.background, 0), colors.background]} locations={[0, 0.88]} style={styles.fade} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignSelf: 'center', width: PHONE_W + 120, alignItems: 'center' },
  phone: {
    width: PHONE_W,
    borderWidth: EDGE,
    borderBottomWidth: 0,
    borderColor: '#0E0F11',
    borderTopLeftRadius: 40,
    borderTopRightRadius: 40,
    backgroundColor: colors.background,
    overflow: 'hidden',
    boxShadow: '0 0 0 1.5px #3A3B40, 0 30px 60px rgba(0, 0, 0, 0.5)',
  },
  screen: { width: 390, height: INNER_H, transform: [{ scale: SCALE }], transformOrigin: '0 0' },
  home: { flex: 1, paddingTop: 54, paddingHorizontal: 20 },
  card: { marginTop: 14 },
  labelRow: { marginTop: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  note: { fontSize: 12, fontVariant: ['tabular-nums'] },
  rows: { marginTop: 10, paddingVertical: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, paddingVertical: 12 },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  rowText: { flex: 1, minWidth: 0 },
  detail: { marginTop: 2, fontVariant: ['tabular-nums'] },
  gain: { fontFamily: fonts.manrope800, fontSize: 15, color: colors.good, fontVariant: ['tabular-nums'] },
  island: { position: 'absolute', top: 9, alignSelf: 'center', width: 66, height: 19, borderRadius: 999, backgroundColor: '#0E0F11' },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: FADE },
});
