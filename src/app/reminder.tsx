/**
 * The notifications ask (approved M6 board 7, and M7 board 1), right after a free trial starts and
 * never before: notification permission is asked for the trial reminder and the monthly stack
 * check-in, both shown as they will look. One neutral button, "Continue" (Apple's guideline
 * 5.1.1(iv); approved App Store fixes board b07), opens the phone's own prompt: Allow turns both
 * on, Don't Allow leaves both off, and Home follows either way. The reminder can be changed in
 * Subscription, the check-in in Profile.
 */
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { CHECKIN_TITLE, nextCheckins } from '../core/checkin';
import { longDate, planOf, reminderAt, shortDate } from '../core/plans';
import { offsetAt, shortDate as dayDate, weekAt } from '../core/weeks';
import { useAccess } from '../data/Access';
import { localArrival } from '../data/checkin';
import { useLog } from '../data/LogState';
import { askPermission, reminderPlan } from '../data/trialReminder';
import { Frame, Heading } from '../features/onboarding/Frame';
import { NotificationPreview } from '../features/onboarding/NotificationPreview';
import { PillButton } from '../ui/components';
import { Icon } from '../ui/Icon';
import { Mascot } from '../ui/Mascot';
import { colors, type } from '../ui/theme';
import { nav } from '../ui/nav';
import { Text } from '../ui/Text';

export default function ReminderAsk() {
  const { entitlement, plans, setReminder, setCheckin } = useAccess();
  const { installWeek, now } = useLog();
  const [busy, setBusy] = useState(false);
  const end = entitlement.expiresAt;
  const key = planOf(entitlement.productId);
  const product = key && plans.state === 'ready' ? plans.plans[key] : null;
  const preview = end ? reminderPlan(entitlement, product, 0) : null;
  const offset = offsetAt(now);
  const firstCheckin = nextCheckins(installWeek ?? weekAt(now, offset), now, localArrival, 1, offset)[0];

  const go = async () => {
    if (busy) return;
    setBusy(true);
    // The phone's prompt, once; both follow its answer, with no second prompt.
    const on = (await askPermission().catch(() => 'denied' as const)) === 'granted';
    await setReminder(on);
    await setCheckin(on, 'ask');
    await nav.replace('/');
  };

  return (
    <Frame
      testID="reminder-ask"
      contentStyle={styles.content}
      footer={
        <PillButton label="Continue" disabled={busy} onPress={() => void go()} testID="reminder-continue" />
      }
    >
      <View style={styles.mascot}>
        <Mascot width={112} face="shades" pose="tilt" />
      </View>
      {/* A no-break space ties "a month." together, so the last line never holds one word. */}
      <Heading
        center
        style={styles.heading}
        title="You're in."
        body={
          end
            ? `Free until ${longDate(end)}. stack can send a heads-up the day before, and a check-in once a\u00A0month.`
            : 'stack can send a heads-up the day before your trial ends, and a check-in once a\u00A0month.'
        }
      />
      {preview ? (
        <View style={styles.preview}>
          <NotificationPreview title={preview.title} body={preview.body} when={shortDate(preview.at)} />
          {/* The board's bell, on the card's top edge, ringed in the background so it cuts the card. */}
          <View style={styles.bell} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
            <Icon name="bell" size={20} color={colors.background} strokeWidth={2.4} />
          </View>
        </View>
      ) : null}
      <NotificationPreview
        style={preview ? styles.second : styles.preview}
        title={CHECKIN_TITLE}
        body="Your stack score and what moved it, every 4 weeks."
        when={dayDate(firstCheckin)}
        label={`The monthly check-in, first on ${dayDate(firstCheckin)}`}
        testID="checkin-preview"
      />
      <Text kind="body" style={[type.secondary, styles.note]}>
        {/* A no-break space keeps "4 weeks" on one line. */}
        {end ? `The reminder on ${shortDate(reminderAt(end))}, then one check-in every 4\u00A0weeks.` : 'One check-in every 4\u00A0weeks.'} Turn either off in Profile.
      </Text>
    </Frame>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20 },
  mascot: { alignItems: 'center', marginTop: 31 },
  heading: { marginTop: 18, paddingHorizontal: 44 },
  preview: { marginTop: 64 },
  second: { marginTop: 10 },
  bell: {
    position: 'absolute',
    top: -24,
    alignSelf: 'center',
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 6,
    borderColor: colors.background,
    backgroundColor: colors.caution,
    alignItems: 'center',
    justifyContent: 'center',
  },
  note: { marginTop: 14, textAlign: 'center', paddingHorizontal: 8, lineHeight: 19 },
});
