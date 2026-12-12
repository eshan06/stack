/**
 * The hard paywall (D7 A; approved onboarding v2 boards 14a, 14b and 16). No close button: the
 * app opens once a plan is active. Every price, the trial and its length come from the store.
 *
 * Shown first after onboarding: Restore at the top right, the title, a phone with their stack's
 * Home (PaywallPhone), then Continue, which starts the yearly plan's free trial. The amount billed
 * is the boldest price, its monthly share follows it in brackets, and Monthly is one small link
 * that swaps the lines in place (Apple's guideline 3.1.2); the terms sit under it in small type,
 * with Terms and Privacy at the bottom, and beside them (approved App Store fixes board b04) one
 * link to what the person can delete without a plan (Apple's guideline 5.1.1(v)): "Account" when
 * signed in, which opens Account (Sign out, Delete account), or else "Your data", which opens
 * Delete my data. Both close back to the paywall.
 *
 * Shown again in place of the app when a trial or plan lapses (`ended`), with the same layout,
 * their real Home on the phone, and whatever trial the store still offers this Apple Account
 * (usually none).
 *
 * Temporary, closed beta builds only (src/data/closedBeta.ts): "Skip for now (beta)" under the
 * links opens the app without a plan, since TestFlight cannot load the plans until the App Store
 * agreements are in place. Never in a public release.
 */
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import type { PlanKey } from '../core/plans';
import { useAccess } from '../data/Access';
import { useAccount } from '../data/account/Account';
import { track } from '../data/telemetry';
import { Frame } from '../features/onboarding/Frame';
import { PaywallPhone } from '../features/onboarding/PaywallPhone';
import { assureLine, disclosure, priceLine, switchLabel } from '../features/onboarding/planCopy';
import { useEstimate } from '../features/onboarding/useEstimate';
import { useRestore } from '../features/onboarding/useRestore';
import { Card, PillButton, TintIcon } from '../ui/components';
import { Icon } from '../ui/Icon';
import { Toast, useToast } from '../ui/Toast';
import { colors, fonts, type, unbounded } from '../ui/theme';
import { nav } from '../ui/nav';
import { Text } from '../ui/Text';

/** The phone's height on the board; shorter on a phone with less room above the footer. */
const PHONE_H = 372;
const PHONE_MIN = 180;
/** The phone's faded bottom ends this far above the footer's first line. */
const PHONE_GAP = 12;

export default function Paywall() {
  const { plans, ended, reminder, purchase, commit, reloadPlans, closedBeta, skipPaywall } = useAccess();
  const estimate = useEstimate();
  const signedIn = useAccount().status === 'signed-in';
  const { height: screenH } = useWindowDimensions();
  const [plan, setPlan] = useState<PlanKey>('yearly');
  const [buying, setBuying] = useState(false);
  const [toast, show] = useToast();
  const restore = useRestore('paywall');
  const [now] = useState(() => Date.now());
  const [footerH, setFooterH] = useState(0);
  const [phoneY, setPhoneY] = useState(0);
  const ready = plans.state === 'ready' ? plans.plans : null;
  const viewed = useRef(false);

  useEffect(() => {
    if (viewed.current || plans.state === 'loading') return;
    viewed.current = true;
    track({ name: 'paywall_viewed', props: { variant: ended ? 'ended' : 'first', trial: !!ready?.yearly.trial } });
  }, [plans.state, ended, ready]);

  const product = ready ? ready[plan] : null;
  const otherPlan: PlanKey = plan === 'yearly' ? 'monthly' : 'yearly';
  const other = ready ? ready[otherPlan] : null;

  const buy = async () => {
    if (!product || buying) return;
    setBuying(true);
    const { result, entitlement } = await purchase(plan);
    setBuying(false);
    if (result === 'purchased' && entitlement) {
      // The reminder ask opens over the paywall, not in its place, and the gate removes the paywall
      // underneath once the ask's fade has ended. Committing during that fade redraws this screen
      // only: the root stack waits for the settled gate (src/ui/RootStack.tsx).
      if (entitlement.trial && reminder === null) await nav.push('/reminder');
      commit(entitlement);
    } else if (result === 'pending') {
      show({ title: 'Waiting for approval', detail: 'The app opens once the purchase is approved.', icon: 'clock', color: colors.caution });
    } else if (result === 'failed') {
      show({ title: "The purchase didn't go through", detail: 'Nothing was charged. Try again in a moment.', icon: 'exclaim', color: colors.bad });
    }
  };

  const skip = () => {
    if (buying) return;
    track({ name: 'paywall_skipped_beta', props: { variant: ended ? 'ended' : 'first' } });
    skipPaywall();
  };

  const assure = product ? assureLine(product.trial, !!ended) : null;
  const price = product ? priceLine(product, plan) : null;

  const footer = (
    <>
      {plans.state === 'loading' ? (
        <View style={styles.assure} accessible accessibilityLabel="Loading plans">
          <ActivityIndicator color={colors.muted} />
        </View>
      ) : null}
      {assure ? (
        <View style={styles.assure} accessible testID="paywall-assure">
          <Icon name={assure.icon} size={18} color={assure.icon === 'check' ? colors.good : colors.muted} strokeWidth={assure.icon === 'check' ? 3 : 2.2} />
          <Text kind="body" style={styles.assureText}>{assure.text}</Text>
        </View>
      ) : null}
      {plans.state === 'unavailable' ? (
        <PillButton label="Try again" onPress={reloadPlans} testID="retry-plans" />
      ) : (
        <PillButton
          label={!product ? 'Loading plans' : buying ? 'One moment' : 'Continue'}
          disabled={!product || buying}
          onPress={() => void buy()}
          testID="subscribe"
        />
      )}
      {price ? (
        <Text kind="body" style={styles.price} testID="paywall-price">
          {price.before}
          <Text kind="body" style={styles.priceBold}>{price.bold}</Text>
          {price.after}
        </Text>
      ) : null}
      {product && other ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => setPlan(otherPlan)}
          disabled={buying}
          hitSlop={8}
          style={({ pressed }) => [styles.switch, pressed && { opacity: 0.6 }]}
          testID={`plan-${otherPlan}`}
        >
          <Text kind="body" style={styles.switchText}>{switchLabel(other, otherPlan, product)}</Text>
        </Pressable>
      ) : null}
      {product ? (
        <Text kind="body" style={styles.disclosure} lineBreakStrategyIOS="push-out" testID="paywall-disclosure">
          {disclosure(product, now)}
        </Text>
      ) : null}
      <View style={styles.links}>
        <Pressable accessibilityRole="link" onPress={() => nav.push('/legal/terms')} hitSlop={8} testID="open-terms">
          <Text kind="body" style={styles.link}>Terms</Text>
        </Pressable>
        <Pressable accessibilityRole="link" onPress={() => nav.push('/legal/privacy')} hitSlop={8} testID="open-privacy">
          <Text kind="body" style={styles.link}>Privacy</Text>
        </Pressable>
        <Pressable
          accessibilityRole="link"
          onPress={() => nav.push(signedIn ? '/account' : '/delete-data')}
          hitSlop={8}
          testID={signedIn ? 'paywall-account' : 'paywall-your-data'}
        >
          <Text kind="body" style={[styles.link, styles.linkNew]}>{signedIn ? 'Account' : 'Your data'}</Text>
        </Pressable>
      </View>
      {closedBeta ? (
        <Pressable accessibilityRole="button" onPress={skip} disabled={buying} style={({ pressed }) => [styles.skip, pressed && { opacity: 0.6 }]} testID="skip-paywall-beta">
          <Text kind="body" style={styles.skipText}>Skip for now (beta)</Text>
        </Pressable>
      ) : null}
    </>
  );

  const restoreButton = (
    <Pressable
      accessibilityRole="button"
      onPress={restore.restore}
      disabled={restore.restoring}
      hitSlop={10}
      style={({ pressed }) => (pressed || restore.restoring) && { opacity: 0.6 }}
      testID="restore"
    >
      <Text kind="body" style={styles.restore}>{restore.restoring ? 'Restoring' : 'Restore'}</Text>
    </Pressable>
  );

  // The phone fills the room between the title and the footer, as on the board, and never less than PHONE_MIN.
  const room = footerH > 0 && phoneY > 0 ? screenH - footerH - phoneY - PHONE_GAP : PHONE_H;
  const phoneH = Math.max(PHONE_MIN, Math.min(PHONE_H, Math.round(room)));

  return (
    <Frame
      testID={ended ? 'paywall-ended' : 'paywall'}
      topRight={restoreButton}
      footer={footer}
      onFooterHeight={setFooterH}
      overlay={<Toast message={toast ?? restore.toast} bottom={restore.toastBottom + 40} />}
    >
      {ended ? (
        <View style={styles.head}>
          <Text kind="display" style={styles.title} accessibilityRole="header">
            {ended === 'trial' ? 'Your free trial is up.' : 'Your plan has ended.'}
          </Text>
          <Text kind="body" style={[type.body, styles.sub]}>Unlock stack to keep your swaps going.</Text>
        </View>
      ) : (
        <View style={styles.head}>
          <Text kind="display" style={styles.title} accessibilityRole="header">
            {'Unlock stack to\nstop paying for junk.'}
          </Text>
        </View>
      )}
      {plans.state === 'unavailable' ? (
        <Card style={styles.unavailable}>
          <View style={styles.infoRow} testID="plans-unavailable">
            <TintIcon icon="cloudOff" color={colors.caution} alpha={0.16} size={36} iconSize={18} strokeWidth={2} />
            <View style={styles.text}>
              <Text kind="body" style={type.rowTitle}>{"Can't reach the App Store"}</Text>
              <Text kind="body" style={[type.secondary, styles.detail]}>The plans load from it. Check your connection, then try again.</Text>
            </View>
          </View>
        </Card>
      ) : null}
      <View style={ended ? styles.phoneEnded : styles.phoneFirst} onLayout={(e) => setPhoneY(e.nativeEvent.layout.y)}>
        <PaywallPhone estimate={estimate} height={phoneH} />
      </View>
    </Frame>
  );
}

const styles = StyleSheet.create({
  text: { flex: 1, minWidth: 0 },
  // The board's title is 92 down and 28 in from each side; the phone 26 under a two-line title.
  head: { marginTop: 39, marginHorizontal: 8 },
  // The first paywall's title breaks where the board's balanced one does: "Unlock stack to / stop paying for junk."
  title: { ...unbounded(26, 30, -0.52), color: colors.text, textAlign: 'center' },
  sub: { marginTop: 8, textAlign: 'center' },
  phoneFirst: { marginTop: 26 },
  phoneEnded: { marginTop: 48 },
  // The board's Restore reads 58 down, level with the top of a step bar's back button, so it sits 7 above the bar's middle.
  restore: { fontFamily: fonts.manrope700, fontSize: 15, lineHeight: 20, color: colors.muted, transform: [{ translateY: -7 }] },
  unavailable: { marginTop: 16 },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  detail: { marginTop: 2 },
  assure: { minHeight: 24, marginBottom: 12, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 },
  assureText: { fontFamily: fonts.manrope800, fontSize: 16, color: colors.text },
  price: { marginTop: 12, textAlign: 'center', fontFamily: fonts.manrope600, fontSize: 15, lineHeight: 20, color: colors.muted, fontVariant: ['tabular-nums'] },
  priceBold: { fontFamily: fonts.manrope800, color: colors.text },
  switch: { marginTop: 8, alignSelf: 'center' },
  switchText: {
    fontFamily: fonts.manrope700,
    fontSize: 14,
    lineHeight: 20,
    color: colors.soft,
    textDecorationLine: 'underline',
    fontVariant: ['tabular-nums'],
  },
  disclosure: {
    marginTop: 16,
    paddingHorizontal: 8,
    textAlign: 'center',
    fontFamily: fonts.manrope600,
    fontSize: 12,
    lineHeight: 17,
    color: '#8E8F94',
    fontVariant: ['tabular-nums'],
  },
  links: { marginTop: 14, minHeight: 24, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 22 },
  link: { fontFamily: fonts.manrope700, fontSize: 13, color: colors.muted },
  // One step brighter than Terms and Privacy, so the board's new link reads as one.
  linkNew: { color: colors.text },
  skip: { marginTop: 4, minHeight: 44, paddingHorizontal: 16, alignSelf: 'center', justifyContent: 'center' },
  skipText: { fontFamily: fonts.manrope700, fontSize: 15, color: colors.soft, textDecorationLine: 'underline' },
});
