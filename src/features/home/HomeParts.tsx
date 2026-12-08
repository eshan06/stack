/**
 * Home's pieces (approved boards 1 and 7a): this week's number over the week strip, the stack
 * card with "fix this first", and the three tiles.
 */
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { Average } from '../../core/stack';
import { dayOfMonth, weekdayShort, type Day } from '../../core/weeks';
import { PillButton } from '../../ui/components';
import { Mascot } from '../../ui/Mascot';
import { Chevron } from '../../ui/parts';
import { Swatch } from '../../ui/Swatch';
import { colors, fonts, type, unbounded } from '../../ui/theme';
import type { StackEntry } from '../../data/logView';
import { scoreColor } from '../stack/parts';
import { formOf, products, ringKind, stackCardLabel, stackCardNote, weekEmptyLine } from '../stack/stackCopy';

/**
 * "THIS WEEK" with "8 products averaged Clean 77", or "No scans yet". A week of scans none of
 * which has a Clean score says "No Clean score yet" instead.
 */
export function ThisWeekRow({ average, scanned }: { average: Average | null; scanned: boolean }) {
  return (
    <View style={styles.thisWeek}>
      <Text style={[type.label, styles.flex]}>THIS WEEK</Text>
      {average && average.clean !== null ? (
        <>
          <Text style={[type.secondary, styles.tabular]}>{products(average.n)} averaged</Text>
          <Text style={[styles.weekScore, { color: scoreColor(average.clean) }]} testID="this-week-score">
            Clean {average.clean}
          </Text>
          <Chevron />
        </>
      ) : (
        <Text style={type.secondary}>{weekEmptyLine(scanned)}</Text>
      )}
    </View>
  );
}

/** Sunday to Saturday; each day's ring takes the colour of that day's Clean average. */
export function WeekStrip({ days, today }: { days: { day: Day; average: Average | null; scanned: boolean }[]; today: Day }) {
  return (
    <View style={styles.strip}>
      {days.map(({ day, average, scanned }) => {
        const isToday = day === today;
        const kind = ringKind(average, scanned);
        const clean = average?.clean ?? null;
        return (
          <View key={day} style={[styles.dayCell, isToday && styles.today]}>
            <Text style={[styles.dayName, { color: isToday ? colors.text : colors.muted }]}>{weekdayShort(day)}</Text>
            <View style={[styles.ring, kind === 'unscored' ? styles.ringUnscored : kind === 'empty' ? styles.ringEmpty : { borderWidth: 2.5, borderColor: scoreColor(clean ?? 0) }]}>
              <Text style={styles.dayNumber}>{dayOfMonth(day)}</Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

/** The stack card: the score, its line and the mascot, then the swap that helps most. */
export function StackCard({
  average,
  size,
  line,
  fix,
  onSwap,
}: {
  average: Average;
  /** How many products the stack holds; `average` may leave out those with no Clean score. */
  size: number;
  line: string | null;
  fix: StackEntry | null;
  onSwap: () => void;
}) {
  const note = stackCardNote(average, size);
  return (
    <View style={styles.stackCard} testID="stack-card">
      <View style={styles.stackTop}>
        <View style={styles.flex}>
          <Text style={type.label}>{stackCardLabel(average, size)}</Text>
          {average.clean === null ? (
            <Text style={[type.secondary, styles.noScore]} testID="stack-no-score">
              No Clean score yet
            </Text>
          ) : (
            <>
              <View style={styles.scoreLine}>
                <Text style={[styles.bigScore, { color: colors.text }]} testID="stack-score">
                  {average.clean}
                </Text>
                <Text style={styles.outOf}>/ 100</Text>
              </View>
              {note ? <Text style={[type.secondary, styles.average]}>{note}</Text> : null}
            </>
          )}
          {line ? <Text style={styles.line}>{line}</Text> : null}
        </View>
        <Mascot width={84} />
      </View>
      {fix?.swap ? (
        <View style={styles.fix}>
          <Swatch seed={fix.row.brand ?? fix.code} size="small" form={formOf(fix)} />
          <View style={styles.flex}>
            <Text style={styles.fixTitle} numberOfLines={1}>
              Swap your {fix.title}
            </Text>
            <Text style={styles.fixDetail} numberOfLines={1}>
              <Text style={{ color: scoreColor(fix.scores?.clean ?? 0), fontFamily: fonts.manrope800 }}>Clean {fix.scores?.clean}</Text>
              {fix.swap.gain > 0 ? ` · +${fix.swap.gain} to your score` : ' · a cleaner pick'}
            </Text>
          </View>
          <Pressable accessibilityRole="button" onPress={onSwap} testID="fix-first" style={({ pressed }) => [styles.swapButton, pressed && { opacity: 0.85 }]}>
            <Text style={styles.swapText}>Swap</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

/** The stack card before anything is saved (board 7a). */
export function EmptyStackCard({ hasScans, onScan, onPick }: { hasScans: boolean; onScan: () => void; onPick: () => void }) {
  return (
    <View style={styles.stackCard} testID="stack-card-empty">
      <View style={styles.stackTop}>
        <View style={styles.flex}>
          <Text style={type.label}>STACK SCORE</Text>
          <Text style={[type.verdict, styles.emptyTitle]}>No stack yet.</Text>
          <Text style={[type.secondary, styles.emptyBody]}>Scan what you take. I&apos;ll average it into one number.</Text>
        </View>
        <Mascot width={84} />
      </View>
      {hasScans ? (
        <PillButton label="Pick from your scans" onPress={onPick} style={styles.emptyButton} testID="pick-from-scans" />
      ) : (
        <PillButton label="Scan your first product" onPress={onScan} style={styles.emptyButton} testID="scan-first" />
      )}
    </View>
  );
}

export function Tile({ value, label }: { value: number; label: string }) {
  return (
    <View style={styles.tile}>
      <Text style={styles.tileValue}>{value}</Text>
      <Text style={styles.tileLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  tabular: { fontVariant: ['tabular-nums'] },
  thisWeek: { height: 24, flexDirection: 'row', alignItems: 'center', gap: 8 },
  weekScore: { fontFamily: fonts.manrope800, fontSize: 15, fontVariant: ['tabular-nums'] },
  strip: { marginHorizontal: -4, flexDirection: 'row', justifyContent: 'space-between' },
  dayCell: { width: 44, paddingVertical: 6, borderRadius: 14, alignItems: 'center', gap: 6 },
  today: { backgroundColor: colors.surface },
  dayName: { fontFamily: fonts.manrope700, fontSize: 12, lineHeight: 16 },
  ring: { width: 36, height: 36, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  ringUnscored: { borderWidth: 2, borderColor: colors.muted },
  ringEmpty: { borderWidth: 2, borderStyle: 'dashed', borderColor: colors.line },
  dayNumber: { fontFamily: fonts.manrope800, fontSize: 14, color: colors.text, fontVariant: ['tabular-nums'] },
  stackCard: { padding: 18, borderRadius: 24, backgroundColor: colors.surface },
  stackTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  scoreLine: { marginTop: 6, flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  noScore: { marginTop: 6 },
  average: { marginTop: 2 },
  bigScore: { ...unbounded(52, 52, -2.08), fontVariant: ['tabular-nums'] },
  outOf: { fontFamily: fonts.manrope700, fontSize: 13, color: colors.muted },
  line: { marginTop: 6, fontFamily: fonts.manrope700, fontSize: 15, lineHeight: 20, color: colors.text },
  fix: { marginTop: 14, paddingTop: 14, borderTopWidth: 1, borderTopColor: colors.line, flexDirection: 'row', alignItems: 'center', gap: 12 },
  fixTitle: { fontFamily: fonts.manrope800, fontSize: 14, lineHeight: 19, color: colors.text },
  fixDetail: { fontFamily: fonts.manrope600, fontSize: 12, lineHeight: 17, color: colors.muted, fontVariant: ['tabular-nums'] },
  swapButton: { height: 32, paddingHorizontal: 14, borderRadius: 999, backgroundColor: colors.text, justifyContent: 'center' },
  swapText: { fontFamily: fonts.manrope800, fontSize: 13, color: colors.ink },
  emptyTitle: { marginTop: 10 },
  emptyBody: { marginTop: 6, lineHeight: 19 },
  emptyButton: { marginTop: 16, minHeight: 48 },
  tile: { flex: 1, minWidth: 0, borderRadius: 18, paddingVertical: 12, paddingHorizontal: 14, backgroundColor: colors.surface },
  tileValue: { ...unbounded(22, 27, -0.44), color: colors.text, fontVariant: ['tabular-nums'] },
  tileLabel: { marginTop: 4, fontFamily: fonts.manrope700, fontSize: 12, lineHeight: 16, color: colors.muted },
});
