/**
 * Profile and settings (approved design 6a, M6 board 12, M7 board 4, and accounts boards 5, 7 and 12),
 * opened from Home: the plan, which opens Subscription, the account (sign in, or who it is signed in
 * with and the last backup, which opens Account), the avoid list, the monthly check-in's switch, the
 * method, reporting a problem, Email support (App Store fixes board b08, the address shown so it
 * works without a mail app), where data comes from, privacy and terms, and deleting the phone's data.
 */
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { nextCheckins } from '../core/checkin';
import { offsetAt, shortDate, weekdayShort } from '../core/weeks';
import { localArrival } from '../data/checkin';
import { useLog } from '../data/LogState';
import { permission } from '../data/trialReminder';

import type { Provider } from '../core/account';
import { planOf } from '../core/plans';
import { useAccess } from '../data/Access';
import { useAccount } from '../data/account/Account';
import { accountRow, takeNotice } from '../features/account/accountCopy';
import { ProviderBadge } from '../features/account/SignInButtons';
import { profileLines } from '../features/onboarding/planCopy';
import { methodVersion } from '../core/rules';
import { APP_VERSION } from '../data/api';
import { useAppState } from '../data/AppState';
import { SUPPORT_EMAIL } from '../core/legal';
import { formatDate } from '../core/methodology';
import { ScanLogProbe } from '../features/profile/ScanLogProbe';
import { Card, TintIcon } from '../ui/components';
import { Mascot } from '../ui/Mascot';
import { Page } from '../ui/Page';
import { Chevron, NavRow, PressRow, Toggle } from '../ui/parts';
import { Toast, useToast } from '../ui/Toast';
import { colors, type } from '../ui/theme';
import { nav } from '../ui/nav';
import { Text } from '../ui/Text';

/** The monthly check-in's row (M7 board 4): on only after a yes and while notifications are allowed. */
function CheckinRow({ onDenied }: { onDenied: () => void }) {
  const { checkin, setCheckin } = useAccess();
  const { installWeek, now } = useLog();
  const [perm, setPerm] = useState<string>('undetermined');

  useEffect(() => {
    void permission().then(setPerm).catch(() => {});
  }, [checkin]);

  const on = checkin === true && perm === 'granted';
  const next = installWeek ? nextCheckins(installWeek, now, localArrival, 1, offsetAt(now))[0] : null;
  const detail =
    checkin === true && perm === 'denied'
      ? 'Notifications are off in Settings'
      : on && next
        ? // No-break spaces keep the next date on one line: it wraps whole, never "Jan" from "3".
          `Every 4 weeks. ${`Next: ${weekdayShort(next)}, ${shortDate(next)}`.replace(/ /g, '\u00A0')}`
        : 'Your stack score, every 4 weeks';

  const toggle = async (value: boolean) => {
    const status = await setCheckin(value, 'profile');
    setPerm(status);
    if (value && status === 'denied') onDenied();
  };

  return (
    <View style={styles.checkinRow} testID="checkin-row">
      <TintIcon icon="calendar" color={colors.muted} alpha={0.12} size={36} iconSize={18} strokeWidth={2} />
      <View style={styles.text}>
        <Text kind="body" style={type.rowTitle}>Monthly check-in</Text>
        <Text kind="body" style={[type.secondary, styles.checkinDetail]} testID="checkin-detail">
          {detail}
        </Text>
      </View>
      <Toggle value={on} onChange={(v) => void toggle(v)} label="Monthly check-in" testID="checkin-toggle" />
    </View>
  );
}

export default function Profile() {
  const { rules, isAvoiding } = useAppState();
  const { entitlement, plans } = useAccess();
  const account = useAccount();
  const insets = useSafeAreaInsets();
  const [toast, show] = useToast();
  const [now] = useState(() => Date.now());

  useFocusEffect(
    useCallback(() => {
      if (takeNotice('account-deleted')) {
        show({ title: 'Account deleted', detail: 'This phone keeps its own copy.', icon: 'check', color: colors.good });
      }
    }, [show]),
  );

  const key = planOf(entitlement.productId);
  const plan = profileLines(entitlement, key && plans.state === 'ready' ? plans.plans[key] : null, now);
  const avoidable = rules.clean.rules.filter((r) => r.applies === 'opt-in');
  const picked = avoidable.filter((r) => isAvoiding(r));
  const switchedOff = rules.clean.rules.filter((r) => r.applies === 'switchable' && !isAvoiding(r));
  const changes = picked.length + switchedOff.length;
  const avoidDetail =
    changes === 0
      ? 'Pick what you stay away from'
      : [
          ...picked.map((r) => r.avoid?.title ?? r.title),
          ...switchedOff.map((r) => `${r.avoid?.title ?? r.title} off`),
        ].join(', ');

  return (
    <Page title="Profile" back="Back" testID="profile" overlay={<Toast message={toast} bottom={Math.max(insets.bottom, 16)} />}>
      <ScanLogProbe />
      <Card style={styles.intro}>
        <PressRow first onPress={() => nav.push('/subscription')} label={`${plan.title}. ${plan.detail} Opens Subscription`} testID="open-subscription" style={styles.introRow}>
          <Mascot width={52} face="shades" />
          <View style={styles.text}>
            <Text kind="body" style={type.rowTitle}>{plan.title}</Text>
            <Text kind="body" style={[type.secondary, styles.introDetail]}>{plan.detail}</Text>
          </View>
          <Chevron />
        </PressRow>
      </Card>

      {account.status === 'loading' ? null : (
        <>
          <Text kind="label" style={[type.label, styles.section]}>ACCOUNT</Text>
          <Card style={styles.card}>
            {account.status === 'signed-in' ? (
              <AccountRow provider={account.provider} {...accountRow(account.provider, account.backedUpAt, now)} />
            ) : (
              <PressRow first height={62} onPress={() => nav.push('/sign-in')} testID="open-sign-in">
                <TintIcon icon="cloudUp" color={colors.good} alpha={0.16} size={36} iconSize={18} strokeWidth={2.2} />
                <View style={styles.text}>
                  <Text kind="body" style={type.rowTitle}>Save your progress</Text>
                  <Text kind="body" style={type.secondary}>Keep your stack on any phone</Text>
                </View>
                <Chevron />
              </PressRow>
            )}
          </Card>
        </>
      )}

      <Text kind="label" style={[type.label, styles.section]}>YOUR SCORE</Text>
      <Card style={styles.card}>
        <NavRow
          first
          icon="ban"
          title="Avoid list"
          detail={avoidDetail}
          value={changes ? `${changes} on` : 'None'}
          onPress={() => nav.push('/avoid-list')}
          testID="open-avoid-list"
        />
      </Card>

      <Text kind="label" style={[type.label, styles.section]}>NOTIFICATIONS</Text>
      <Card style={styles.card}>
        <CheckinRow
          onDenied={() =>
            show({
              title: 'Notifications are off for stack',
              detail: 'Turn them on in Settings to get the check-in.',
              icon: 'info',
              color: colors.caution,
              action: { label: 'Settings', onPress: () => void Linking.openSettings() },
            })
          }
        />
      </Card>

      <Text kind="label" style={[type.label, styles.section]}>THE METHOD</Text>
      <Card style={styles.card}>
        <NavRow
          first
          icon="book"
          title="How we score"
          detail={`Method v${methodVersion(rules)}, public`}
          onPress={() => nav.push('/methodology')}
          testID="open-method"
        />
        <NavRow
          icon="flag"
          title="Report a problem"
          detail="Wrong data or a score you doubt"
          onPress={() => nav.push('/report')}
        />
      </Card>

      {/* Approved App Store fixes board b08: the one address that answers, for questions and privacy requests. */}
      <Text kind="label" style={[type.label, styles.section]}>HELP</Text>
      <Card style={styles.card}>
        <NavRow
          first
          icon="mail"
          title="Email support"
          detail={SUPPORT_EMAIL}
          onPress={() => void Linking.openURL(`mailto:${SUPPORT_EMAIL}`).catch(() => undefined)}
          testID="email-support"
        />
      </Card>

      <Text kind="label" style={[type.label, styles.section]}>YOUR DATA</Text>
      <Card style={styles.card}>
        <NavRow
          first
          icon="database"
          title="Where data comes from"
          detail="USDA, Open Food Facts, NIH"
          onPress={() => nav.push({ pathname: '/methodology', params: { at: 'data' } })}
        />
        <NavRow
          icon="shield"
          title="Privacy, terms and disclosures"
          detail="What leaves this phone, and why"
          onPress={() => nav.push('/legal')}
          testID="open-legal"
        />
        <NavRow
          danger
          icon="trash"
          title="Delete my data"
          detail="Avoid list, settings and scan history"
          onPress={() => nav.push('/delete-data')}
          testID="delete-data"
        />
      </Card>

      <Text kind="body" style={[type.secondary, styles.version]}>
        stack {APP_VERSION} · rules v{methodVersion(rules)}, updated {formatDate(rules.updated)}
      </Text>
    </Page>
  );
}

function AccountRow({ provider, title, detail }: { provider: Provider; title: string; detail: string }) {
  return (
    <PressRow first height={62} onPress={() => nav.push('/account')} testID="open-account">
      <ProviderBadge provider={provider} />
      <View style={styles.text}>
        <Text kind="body" style={type.rowTitle}>{title}</Text>
        <Text kind="body" style={type.secondary} testID="account-backed-up">
          {detail}
        </Text>
      </View>
      <Chevron />
    </PressRow>
  );
}

const styles = StyleSheet.create({
  text: { flex: 1, minWidth: 0 },
  intro: { marginTop: 18, paddingVertical: 2 },
  introRow: { gap: 14 },
  introDetail: { marginTop: 2, lineHeight: 18 },
  section: { marginTop: 22 },
  card: { marginTop: 8 },
  checkinRow: { minHeight: 66, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 12 },
  checkinDetail: { marginTop: 2 },
  version: { marginTop: 18, textAlign: 'center', fontVariant: ['tabular-nums'] },
});
