/**
 * Report a problem (approved design 5): pick what's wrong, add a note, send. The report
 * carries the barcode, app version and rules version, and nothing about the person.
 * Opened from a result, or from Profile, where it reports the last product looked up.
 */
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { REPORT_MAX_DETAILS, REPORT_REASONS, type ReportReason } from '../core/api';
import { formatBarcode, normalizeBarcode } from '../core/barcode';
import { APP_VERSION, sendReport, type ReportOutcome } from '../data/api';
import { useAppState } from '../data/AppState';
import { useScoredProduct } from '../features/result/useProduct';
import { Card, PillButton, TintIcon } from '../ui/components';
import { productTitle } from '../ui/copy';
import { Icon } from '../ui/Icon';
import { PressRow } from '../ui/parts';
import { Sheet, SheetHead } from '../ui/Sheet';
import { colors, fonts, type, unbounded } from '../ui/theme';
import { nav } from '../ui/nav';
import { Text, TextInput } from '../ui/Text';

const REASON_TEXT: Record<ReportReason, string> = {
  'wrong-product': 'Wrong product',
  'wrong-data': 'Nutrition or ingredients are off',
  disagree: 'I disagree with a score',
  other: 'Something else',
};

const FAILED: Record<Exclude<ReportOutcome, 'sent'>, string> = {
  offline: "No signal here. Your report is still on this screen; send it once you're back.",
  down: "That didn't go through. It's on us; try again in a minute.",
  busy: 'Too many reports from this connection. Try again in a minute.',
  refused: "That report didn't fit. Pick a reason and keep the note under 500 characters.",
};

function Radio({ text, on, onPress, first }: { text: string; on: boolean; onPress: () => void; first: boolean }) {
  return (
    <PressRow first={first} onPress={onPress} testID={`reason-${text}`}>
      <View
        style={[styles.radio, { borderColor: on ? colors.text : colors.muted }]}
        accessibilityElementsHidden
        importantForAccessibility="no"
      >
        {on ? <View style={styles.radioDot} /> : null}
      </View>
      <Text kind="body" style={type.rowTitle} accessibilityRole="radio" accessibilityState={{ checked: on }}>
        {text}
      </Text>
    </PressRow>
  );
}

export default function ReportProblem() {
  const params = useLocalSearchParams<{ code?: string }>();
  const { recent, rules } = useAppState();
  const code = params.code ?? recent[0]?.product.code;
  const scored = useScoredProduct(code);
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState('');
  const [sending, setSending] = useState(false);
  const [outcome, setOutcome] = useState<ReportOutcome | null>(null);

  if (!scored) {
    return (
      <Sheet label="Report a problem" testID="report-sheet">
        <SheetHead title="Report a problem" />
        <Text kind="body" style={[type.body, styles.empty]}>
          Scan the product first. Its result has a link to report it, with the barcode filled in.
        </Text>
        <PillButton label="Back to scanning" onPress={() => nav.dismissTo('/scan')} style={styles.emptyButton} />
      </Sheet>
    );
  }

  const { product, gains, clean } = scored;
  const barcode = normalizeBarcode(product.code);

  if (outcome === 'sent') {
    return (
      <Sheet label="Report sent" testID="report-sent">
        <View style={styles.sent}>
          <TintIcon icon="check" size={52} iconSize={24} strokeWidth={2.4} />
          <Text kind="title" style={[styles.sentTitle]} accessibilityRole="header">
            Got it. Thanks.
          </Text>
          <Text kind="body" style={[type.body, styles.sentBody]}>
            We read every report. Fixes show up in the method&apos;s change log.
          </Text>
        </View>
        <PillButton label="Done" onPress={() => nav.back()} style={styles.emptyButton} testID="report-done" />
      </Sheet>
    );
  }

  const send = async () => {
    if (!reason || sending) return;
    setSending(true);
    const result = await sendReport({
      barcode: product.code,
      reason,
      details: details.trim(),
      appVersion: APP_VERSION,
      rulesVersion: rules.version,
    });
    setSending(false);
    setOutcome(result);
  };

  return (
    <Sheet
      label="Report a problem"
      fill
      testID="report-sheet"
      footer={
        <PillButton
          label={sending ? 'Sending' : 'Send report'}
          disabled={!reason || sending}
          onPress={() => void send()}
          testID="send-report"
        />
      }
    >
      <SheetHead title="Report a problem" />
      <Card style={styles.productCard}>
        <View style={styles.productRow}>
          <View style={styles.barcodeBox}>
            <Icon name="barcode" size={18} color={colors.muted} />
          </View>
          <View style={styles.text}>
            <Text kind="body" style={type.rowTitle} lines={1}>
              {productTitle(product)}
            </Text>
            <Text kind="body" style={[type.secondary, styles.tabular]}>
              {barcode ? formatBarcode(barcode) : product.code} · Clean {clean.score} · Gains {gains.score}
            </Text>
          </View>
        </View>
      </Card>

      <Text kind="label" style={[type.label, styles.section]}>WHAT&apos;S WRONG</Text>
      <Card style={styles.card}>
        <View accessibilityRole="radiogroup">
          {REPORT_REASONS.map((r, i) => (
            <Radio key={r} first={i === 0} text={REASON_TEXT[r]} on={reason === r} onPress={() => setReason(r)} />
          ))}
        </View>
      </Card>

      <Text kind="label" style={[type.label, styles.section]}>TELL US MORE</Text>
      <Card style={[styles.card, styles.inputCard]}>
        <TextInput
          kind="body"
          value={details}
          onChangeText={setDetails}
          maxLength={REPORT_MAX_DETAILS}
          multiline
          placeholder="What does your pack say?"
          placeholderTextColor={colors.muted}
          selectionColor={colors.good}
          cursorColor={colors.good}
          style={styles.input}
          accessibilityLabel="Tell us more"
          testID="report-details"
        />
        <Text kind="body" style={[type.secondary, styles.counter]}>
          {details.length} / {REPORT_MAX_DETAILS}
        </Text>
      </Card>
      <Text kind="body" style={[type.secondary, styles.privacy]}>
        Sent with the barcode, app version and rules version. No name, no email, no account. Fixes show up in the
        method&apos;s change log.
      </Text>
      {outcome ? (
        <Text kind="body" accessibilityRole="alert" style={[type.secondary, styles.failed]}>
          {FAILED[outcome]}
        </Text>
      ) : null}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  text: { flex: 1, minWidth: 0 },
  tabular: { fontVariant: ['tabular-nums'] },
  productCard: { marginTop: 14 },
  productRow: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 12 },
  barcodeBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  section: { marginTop: 20 },
  card: { marginTop: 8 },
  radio: { width: 22, height: 22, borderRadius: 999, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 10, height: 10, borderRadius: 999, backgroundColor: colors.text },
  inputCard: { paddingVertical: 14, minHeight: 96 },
  input: {
    minHeight: 44,
    padding: 0,
    fontFamily: fonts.manrope600,
    fontSize: 15,
    lineHeight: 22,
    color: colors.text,
    textAlignVertical: 'top',
  },
  counter: { marginTop: 8, textAlign: 'right', fontVariant: ['tabular-nums'] },
  privacy: { marginTop: 12, lineHeight: 19 },
  failed: { marginTop: 10, lineHeight: 19, color: colors.caution },
  empty: { marginTop: 12 },
  emptyButton: { marginTop: 24 },
  sent: { marginTop: 22, alignItems: 'center' },
  sentTitle: {
    marginTop: 16,
    ...unbounded(20, 25, -0.2),
    color: colors.text,
    textAlign: 'center',
  },
  sentBody: { marginTop: 8, textAlign: 'center' },
});
