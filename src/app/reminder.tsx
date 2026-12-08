/**
 * The trial reminder ask (approved M6 board 7), right after a free trial starts and never
 * before: notification permission is asked for the one reminder it is for. "Remind me" shows the
 * system prompt; "Not now" goes straight to Home. Either can be changed in Subscription.
 */
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { longDate, planOf, reminderAt, shortDate } from '../core/plans';
import { whenIdle } from '../core/transitions';
import { useAccess } from '../data/Access';
import { reminderPlan } from '../data/trialReminder';
import { Frame, FooterLink, Heading } from '../features/onboarding/Frame';
import { NotificationPreview } from '../features/onboarding/NotificationPreview';
import { PillButton } from '../ui/components';
import { Icon } from '../ui/Icon';
import { Mascot } from '../ui/Mascot';
import { colors, type } from '../ui/theme';

export default function ReminderAsk() {
  const { entitlement, plans, setReminder } = useAccess();
  const [busy, setBusy] = useState(false);
  const end = entitlement.expiresAt;
  const key = planOf(entitlement.productId);
  const product = key && plans.state === 'ready' ? plans.plans[key] : null;
  const preview = end ? reminderPlan(entitlement, product, 0) : null;

  const answer = async (on: boolean) => {
    if (busy) return;
    setBusy(true);
    await setReminder(on);
    await whenIdle(() => router.replace('/'));
  };

  return (
    <Frame
      testID="reminder-ask"
      contentStyle={styles.content}
      footer={
        <>
          <PillButton label="Remind me" disabled={busy} onPress={() => void answer(true)} testID="remind-me" />
          <FooterLink label="Not now" disabled={busy} onPress={() => void answer(false)} testID="not-now" />
        </>
      }
    >
      <View style={styles.mascot}>
        <Mascot width={112} face="shades" pose="tilt" />
      </View>
      <Heading
        center
        style={styles.heading}
        title="You're in."
        body={end ? `Free until ${longDate(end)}. Want a heads-up the day before?` : 'Want a heads-up the day before your trial ends?'}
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
      {end ? (
        <Text style={[type.secondary, styles.note]}>One notification, on {shortDate(reminderAt(end))}. Turn it off in Profile, Subscription.</Text>
      ) : null}
    </Frame>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20 },
  mascot: { alignItems: 'center', marginTop: 31 },
  heading: { marginTop: 18, paddingHorizontal: 44 },
  preview: { marginTop: 64 },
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
