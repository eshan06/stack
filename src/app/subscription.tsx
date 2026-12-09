/**
 * Subscription and restore (approved M6 board 10), from Profile or a tap on the trial reminder:
 * what plan this is, when it next charges or ends, the reminder switch while a trial runs,
 * Apple's own screen to change or cancel it, and Restore purchases.
 */
import { useEffect, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { dateMaybeYear, planOf, reminderAt, shortDate } from '../core/plans';
import { useAccess } from '../data/Access';
import { permission } from '../data/trialReminder';
import { statusFor } from '../features/onboarding/planCopy';
import { useRestore } from '../features/onboarding/useRestore';
import { BarPage } from '../ui/BarPage';
import { Card, Row } from '../ui/components';
import { Mascot } from '../ui/Mascot';
import { Badge, NavRow, Toggle } from '../ui/parts';
import { Toast, useToast } from '../ui/Toast';
import { colors, fonts, type, unbounded } from '../ui/theme';
import { Text } from '../ui/Text';

export default function Subscription() {
  const { entitlement: e, plans, reminder, setReminder, manage } = useAccess();
  const insets = useSafeAreaInsets();
  const restore = useRestore('subscription');
  const [toast, show] = useToast();
  const [perm, setPerm] = useState<string>('undetermined');
  const [now] = useState(() => Date.now());

  useEffect(() => {
    void permission().then(setPerm).catch(() => {});
  }, [reminder]);

  const key = planOf(e.productId);
  const product = key && plans.state === 'ready' ? plans.plans[key] : null;
  const s = statusFor(e, product, now);
  const showReminder = e.trial && e.willRenew !== false && e.expiresAt !== undefined;
  const reminderOn = reminder === true && perm !== 'denied';

  const toggleReminder = async (on: boolean) => {
    const status = await setReminder(on);
    setPerm(status);
    if (on && status === 'denied') {
      show({
        title: 'Notifications are off for stack',
        detail: 'Turn them on in Settings to get the reminder.',
        icon: 'info',
        color: colors.caution,
        action: { label: 'Settings', onPress: () => void Linking.openSettings() },
      });
    }
  };

  return (
    <BarPage
      title="Subscription"
      testID="subscription"
      overlay={<Toast message={toast ?? restore.toast} bottom={Math.max(insets.bottom, 16) + 8} />}
    >
      <View style={styles.status} testID="subscription-status" accessible accessibilityLabel={`${s.badge.toLowerCase()}. ${s.head} ${s.line}`}>
        <View style={styles.text}>
          <View style={styles.badge}>
            <Badge text={s.badge} color={s.color} />
          </View>
          <Text kind="title" style={styles.head}>{s.head}</Text>
          <Text kind="body" style={[type.secondary, styles.line]}>{s.line}</Text>
        </View>
        <Mascot width={70} face="shades" />
      </View>

      <Card style={styles.card}>
        <Row first height={56}>
          <Text kind="body" style={[type.rowTitle, styles.text]}>Plan</Text>
          <Text kind="body" style={styles.value}>{key === 'monthly' ? 'Monthly' : 'Yearly'}</Text>
        </Row>
        {e.expiresAt !== undefined ? (
          <Row height={56}>
            <Text kind="body" style={[type.rowTitle, styles.text]}>{e.willRenew === false ? 'Ends' : e.trial ? 'First charge' : 'Next charge'}</Text>
            <Text kind="body" style={styles.value} testID="next-charge">
              {dateMaybeYear(e.expiresAt, now)}
              {e.willRenew !== false && product ? `, ${product.displayPrice}` : ''}
            </Text>
          </Row>
        ) : null}
        {showReminder && e.expiresAt !== undefined ? (
          <Row height={56}>
            <View style={styles.text}>
              <Text kind="body" style={type.rowTitle}>Trial reminder</Text>
              <Text kind="body" style={[type.secondary, styles.line]}>
                {perm === 'denied' && reminder ? 'Notifications are off in Settings' : `A notification on ${shortDate(reminderAt(e.expiresAt))}`}
              </Text>
            </View>
            <Toggle value={reminderOn} onChange={(on) => void toggleReminder(on)} label="Trial reminder" testID="reminder-toggle" />
          </Row>
        ) : null}
      </Card>

      <Card style={styles.card}>
        <NavRow first action icon="external" title="Manage in the App Store" detail="Change plan or cancel" onPress={() => void manage()} testID="manage" />
        <NavRow
          action
          icon="history"
          title={restore.restoring ? 'Restoring' : 'Restore purchases'}
          detail="On a new phone, or after reinstalling"
          onPress={restore.restore}
          testID="restore"
        />
      </Card>

      <Text kind="body" style={[type.secondary, styles.note]}>{s.note}</Text>
    </BarPage>
  );
}

const styles = StyleSheet.create({
  text: { flex: 1, minWidth: 0 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 18, borderRadius: 24, backgroundColor: colors.surface },
  badge: { flexDirection: 'row' },
  head: { ...unbounded(19, 24, -0.19), marginTop: 10, color: colors.text },
  line: { marginTop: 4, lineHeight: 19 },
  card: { marginTop: 14 },
  value: { fontFamily: fonts.manrope700, fontSize: 15, color: colors.muted, fontVariant: ['tabular-nums'] },
  note: { marginTop: 16, lineHeight: 20 },
});

