/**
 * Approved designs 1a to 1c: one calm panel for every failed lookup. The frame stays frozen,
 * the brackets go grey, the panel says what happened and keeps the barcode for one tap.
 * "Too many lookups" counts down and wakes up by itself. No mascot (a camera screen) and grey,
 * not terracotta, since nothing is wrong with the product.
 */
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatBarcode, type NormalizedBarcode } from '../../core/barcode';
import type { ErrorReason } from '../../data/api';
import { PillButton, TintIcon } from '../../ui/components';
import type { IconName } from '../../ui/Icon';
import { lookupErrorBody } from '../../ui/copy';
import { colors, fonts, layout, type } from '../../ui/theme';
import { Text } from '../../ui/Text';

const STATES: Record<ErrorReason, { icon: IconName; label: string; title: string; body: string }> = {
  offline: {
    icon: 'wifiOff',
    label: 'NO CONNECTION',
    title: 'No signal here.',
    body: "I need the internet to look this up. Once you're back, one tap tries again.",
  },
  down: {
    icon: 'cloudOff',
    label: 'LOOKUP IS DOWN',
    title: "That's on us, not you.",
    body: "My lookup service isn't answering right now. Give it a minute, then try again.",
  },
  busy: {
    icon: 'timer',
    label: 'TOO MANY LOOKUPS',
    title: 'Easy. One minute.',
    body: lookupErrorBody(false),
  },
};

/** "0:42" */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function useCountdown(until: number | null): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (until === null) return;
    const timer = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(timer);
  }, [until]);
  return until === null ? 0 : Math.max(0, (until - now) / 1000);
}

export function LookupError({
  barcode,
  reason,
  retryAt,
  visitor = false,
  onRetry,
  onScanAnother,
}: {
  barcode: NormalizedBarcode;
  reason: ErrorReason;
  /** When the busy state lets the user try again, ms since epoch. */
  retryAt: number | null;
  /** The busy state came from this connection's own limit, not the shared Open Food Facts one. */
  visitor?: boolean;
  onRetry: () => void;
  onScanAnother: () => void;
}) {
  const insets = useSafeAreaInsets();
  const state = STATES[reason];
  const left = useCountdown(reason === 'busy' ? retryAt : null);
  const waiting = reason === 'busy' && left > 0;
  return (
    <View
      accessibilityRole="alert"
      style={[styles.panel, { paddingBottom: insets.bottom + 16 }]}
      testID={`lookup-error-${reason}`}
    >
      <View style={styles.head}>
        <TintIcon icon={state.icon} color={colors.muted} alpha={0.14} size={36} iconSize={18} strokeWidth={2} />
        <Text kind="label" style={type.label}>{state.label}</Text>
      </View>
      <Text kind="title" style={[type.verdict, styles.title]} accessibilityRole="header">
        {state.title}
      </Text>
      <Text kind="body" style={[type.body, styles.body]}>{reason === 'busy' ? lookupErrorBody(visitor) : state.body}</Text>
      <View style={styles.codeRow}>
        <Text kind="body" style={styles.code}>{formatBarcode(barcode)}</Text>
        <Text kind="body" style={type.secondary}>Saved</Text>
      </View>
      <PillButton
        label={waiting ? `Try again in ${clock(left)}` : 'Try again'}
        disabled={waiting}
        onPress={onRetry}
        style={styles.pill}
        testID="try-again"
      />
      <Pressable accessibilityRole="button" onPress={onScanAnother} style={styles.another} testID="scan-something-else">
        <Text kind="body" style={styles.anotherText}>Scan something else</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: 22,
    paddingHorizontal: layout.side,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    backgroundColor: colors.surface,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { marginTop: 14 },
  body: { marginTop: 8 },
  codeRow: {
    marginTop: 16,
    paddingTop: 14,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  code: {
    fontFamily: fonts.manrope800,
    fontSize: 16,
    letterSpacing: 0.64,
    color: colors.text,
    fontVariant: ['tabular-nums'],
  },
  pill: { marginTop: 18 },
  another: { marginTop: 4, alignSelf: 'center', paddingHorizontal: 16, paddingVertical: 10 },
  anotherText: { fontFamily: fonts.manrope700, fontSize: 15, lineHeight: 24, color: colors.text },
});
