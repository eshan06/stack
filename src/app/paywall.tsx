/**
 * The hard paywall (D7 A; approved M6 boards 6a, 6b and 11). No close button: the app opens once
 * a plan is active. Every price, the trial and its length come from the store. The amount
 * billed is the largest price on screen, and the terms sit right above the button, as Apple's
 * guideline 3.1.2 asks; Restore, Terms and Privacy are always one tap away.
 *
 * Shown first after onboarding, with the estimate from the onboarding answers as a banner, and
 * again in place of the app when a trial or plan lapses (`ended`), then without the estimate, the
 * timeline or the benefits, and with whatever trial the store still offers this Apple Account
 * (usually none). Every block sits 16 px from the next, as on the boards.
 */
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { LinearGradient } from 'expo-linear-gradient';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import {
  perMonth,
  perPeriod,
  reminderAt,
  shortDate,
  trialEnd,
  trialNoun,
  yearlySaving,
  type PlanKey,
  type Plans,
} from '../core/plans';
import { whenIdle } from '../core/transitions';
import { useAccess } from '../data/Access';
import { track } from '../data/telemetry';
import { Frame } from '../features/onboarding/Frame';
import { ctaLabel, finePrint, monthlyNote } from '../features/onboarding/planCopy';
import { useEstimate } from '../features/onboarding/useEstimate';
import { useRestore } from '../features/onboarding/useRestore';
import { Card, PillButton, TintIcon } from '../ui/components';
import { Icon, type IconName } from '../ui/Icon';
import { Mascot } from '../ui/Mascot';
import { Toast, useToast } from '../ui/Toast';
import { colors, fonts, tint, type, unbounded } from '../ui/theme';

const BENEFITS: { text: string; icon: IconName; color: string }[] = [
  { text: 'Unlimited food and supplement scans', icon: 'barcode', color: colors.good },
  { text: 'Five safety checks on supplements', icon: 'shieldCheck', color: colors.bad },
  { text: 'Swaps ranked by price per gram', icon: 'swaps', color: colors.caution },
  { text: 'Your stack score and weekly Progress', icon: 'chart', color: colors.good },
];
/** The space between the paywall's blocks (boards 6a, 6b and 11). */
const GAP = 16;

export default function Paywall() {
  const { plans, ended, endedAt, reminder, purchase, commit, reloadPlans } = useAccess();
  const [plan, setPlan] = useState<PlanKey>('yearly');
  const [buying, setBuying] = useState(false);
  const [toast, show] = useToast();
  const restore = useRestore('paywall');
  const [now] = useState(() => Date.now());
  const ready = plans.state === 'ready' ? plans.plans : null;
  const viewed = useRef(false);

  useEffect(() => {
    if (viewed.current || plans.state === 'loading') return;
    viewed.current = true;
    track({ name: 'paywall_viewed', props: { variant: ended ? 'ended' : 'first', trial: !!ready?.yearly.trial } });
  }, [plans.state, ended, ready]);

  const product = ready ? ready[plan] : null;
  const trial = product?.trial ?? null;

  const buy = async () => {
    if (!product || buying) return;
    setBuying(true);
    const { result, entitlement } = await purchase(plan);
    setBuying(false);
    if (result === 'purchased' && entitlement) {
      // The reminder ask opens over the paywall, not in its place. Replacing would take the paywall
      // out of the app while its fade-out still runs, and the native stack then reports that fade's
      // progress to listeners that are gone ("Sending `onAnimatedValueUpdate` with no listeners
      // registered"). The gate removes the paywall underneath once the fade has ended.
      if (entitlement.trial && reminder === null) await whenIdle(() => router.push('/reminder'));
      commit(entitlement);
    } else if (result === 'pending') {
      show({ title: 'Waiting for approval', detail: 'The app opens once the purchase is approved.', icon: 'clock', color: colors.caution });
    } else if (result === 'failed') {
      show({ title: "The purchase didn't go through", detail: 'Nothing was charged. Try again in a moment.', icon: 'exclaim', color: colors.bad });
    }
  };

  const footer = (
    <>
      {product && !ended ? <Text style={styles.fine}>{finePrint(product, trial, now)}</Text> : null}
      {plans.state === 'unavailable' ? (
        <PillButton label="Try again" onPress={reloadPlans} testID="retry-plans" />
      ) : (
        <PillButton
          label={!product ? 'Loading plans' : buying ? 'One moment' : ctaLabel(product, trial)}
          disabled={!product || buying}
          onPress={() => void buy()}
          testID="subscribe"
        />
      )}
      <View style={styles.links}>
        <Pressable accessibilityRole="button" onPress={restore.restore} disabled={restore.restoring} hitSlop={8} testID="restore">
          <Text style={styles.link}>{restore.restoring ? 'Restoring' : 'Restore'}</Text>
        </Pressable>
        <Pressable accessibilityRole="link" onPress={() => router.push('/legal/terms')} hitSlop={8} testID="open-terms">
          <Text style={styles.link}>Terms</Text>
        </Pressable>
        <Pressable accessibilityRole="link" onPress={() => router.push('/legal/privacy')} hitSlop={8} testID="open-privacy">
          <Text style={styles.link}>Privacy</Text>
        </Pressable>
      </View>
    </>
  );

  return (
    <Frame testID={ended ? 'paywall-ended' : 'paywall'} footer={footer} overlay={<Toast message={toast ?? restore.toast} bottom={restore.toastBottom + 40} />}>
      {ended ? <EndedHead kind={ended} at={endedAt} /> : <FirstHead />}
      {ended ? null : <EstimateChip />}
      {ended ? null : <Benefits />}
      {plans.state === 'loading' ? (
        <View style={styles.loading} accessibilityLabel="Loading plans">
          <ActivityIndicator color={colors.muted} />
        </View>
      ) : plans.state === 'unavailable' ? (
        <Card style={styles.unavailable}>
          <View style={styles.infoRow} testID="plans-unavailable">
            <TintIcon icon="cloudOff" color={colors.caution} alpha={0.16} size={36} iconSize={18} strokeWidth={2} />
            <View style={styles.text}>
              <Text style={type.rowTitle}>{"Can't reach the App Store"}</Text>
              <Text style={[type.secondary, styles.detail]}>The plans load from it. Check your connection, then try again.</Text>
            </View>
          </View>
        </Card>
      ) : ready ? (
        <>
          <Middle plans={ready} plan={plan} now={now} />
          <PlanCards plans={ready} plan={plan} onPick={setPlan} />
          {/* With no benefits or timeline above them, the terms sit right under the plans (board 11). */}
          {ended && product ? <Text style={[styles.fine, styles.endedFine]}>{finePrint(product, trial, now)}</Text> : null}
        </>
      ) : null}
    </Frame>
  );
}

function FirstHead() {
  return (
    <View style={styles.firstHead}>
      <Text style={[styles.title, styles.text]} accessibilityRole="header">
        Stop paying for junk.
      </Text>
      <View style={styles.headMascot}>
        <Mascot width={92} pose="tilt" />
      </View>
    </View>
  );
}

function EndedHead({ kind, at }: { kind: 'trial' | 'plan'; at: number | null }) {
  return (
    <View style={styles.endedHead}>
      <Mascot width={112} face="flat" />
      <Text style={[styles.title, styles.center, styles.endedTitle]} accessibilityRole="header">
        {kind === 'trial' ? 'Your free trial is up.' : 'Your plan has ended.'}
      </Text>
      <Text style={[type.body, styles.center, styles.endedSub]}>
        {at !== null ? `It ended ${shortDate(at)}. ` : ''}Your stack, scans and avoid list are all still here. Pick a plan to
        keep scanning.
      </Text>
    </View>
  );
}

/** The estimate from onboarding (board 5), carried onto the paywall as one banner. */
function EstimateChip() {
  const estimate = useEstimate();
  if (!estimate || estimate.path.length < 2) return null;
  const first = estimate.path[0];
  const last = estimate.path[estimate.path.length - 1];
  const head = `Clean ${first} to ${last} by ${shortDate(estimate.dates[estimate.dates.length - 1])}`;
  return (
    <View style={styles.chip} accessible accessibilityLabel={`${head}. ${estimate.chip}`} testID="estimate-chip">
      <Svg width={54} height={24} viewBox="0 0 54 24">
        <Path d="M2 19 C10 19 12 10 20 10 S32 7 36 6 S48 4 52 4" fill="none" stroke={colors.good} strokeWidth={3} strokeLinecap="round" />
      </Svg>
      <View style={styles.text}>
        <Text style={styles.chipHead}>{head}</Text>
        <Text style={styles.chipLine} numberOfLines={1}>
          {estimate.chip}
        </Text>
      </View>
    </View>
  );
}

function Benefits() {
  return (
    <View style={styles.benefits}>
      {BENEFITS.map((b) => (
        <View key={b.text} style={styles.benefit}>
          <TintIcon icon={b.icon} color={b.color} alpha={0.16} size={28} iconSize={15} strokeWidth={2.4} />
          <Text style={styles.benefitText}>{b.text}</Text>
        </View>
      ))}
    </View>
  );
}

/** Yearly with a trial: the dated timeline. Monthly beside a yearly trial: why there is none. */
function Middle({ plans, plan, now }: { plans: Plans; plan: PlanKey; now: number }) {
  const yearlyTrial = plans.yearly.trial;
  if (plan === 'yearly' && yearlyTrial) {
    const end = trialEnd(now, yearlyTrial);
    const steps: { date: string; what: string; align: 'flex-start' | 'center' | 'flex-end'; icon: IconName; color: string }[] = [
      { date: 'Today', what: 'Full access', align: 'flex-start', icon: 'check', color: colors.good },
      { date: shortDate(reminderAt(end)), what: 'Reminder', align: 'center', icon: 'bell', color: colors.caution },
      { date: shortDate(end), what: `First ${plans.yearly.displayPrice}`, align: 'flex-end', icon: 'card', color: colors.text },
    ];
    return (
      <View
        style={styles.timeline}
        accessible
        accessibilityLabel={`Today, full access. ${steps[1].date}, a reminder. ${steps[2].date}, the first ${plans.yearly.displayPrice}.`}
        testID="trial-timeline"
      >
        <View style={styles.track} />
        <LinearGradient
          colors={[colors.good, colors.caution, tint(colors.caution, 0)]}
          locations={[0, 0.5, 1]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.track}
        />
        <View style={styles.steps}>
          {steps.map((s, i) => (
            <View key={s.what} style={[styles.stepCol, { alignItems: s.align }]}>
              <View style={[styles.stepDot, { backgroundColor: i === 0 ? s.color : colors.surface2 }]}>
                <Icon name={s.icon} size={14} color={i === 0 ? colors.ink : s.color} strokeWidth={2.6} />
              </View>
              <Text style={styles.stepDate}>{s.date}</Text>
              <Text style={styles.stepWhat}>{s.what}</Text>
            </View>
          ))}
        </View>
      </View>
    );
  }
  if (plan === 'monthly' && yearlyTrial) {
    return (
      <View style={[styles.timeline, styles.infoRow]} testID="monthly-note">
        <TintIcon icon="card" color={colors.muted} alpha={0.12} size={36} iconSize={18} strokeWidth={2} />
        <View style={styles.text}>
          <Text style={type.rowTitle}>Monthly starts today</Text>
          <Text style={[type.secondary, styles.detail]}>{monthlyNote(yearlyTrial)}</Text>
        </View>
      </View>
    );
  }
  return null;
}

function PlanCards({ plans, plan, onPick }: { plans: Plans; plan: PlanKey; onPick: (p: PlanKey) => void }) {
  const save = yearlySaving(plans);
  const month = perMonth(plans.yearly);
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Plans" style={styles.plans}>
      <PlanCard
        on={plan === 'yearly'}
        onPress={() => onPick('yearly')}
        name="Yearly"
        sub={plans.yearly.trial ? `${trialNoun(plans.yearly.trial)} free` : 'Billed yearly'}
        price={`${plans.yearly.displayPrice} ${perPeriod(plans.yearly.period)}`}
        per={month ? `${month} a month` : null}
        badge={save ? `SAVE ${save}%` : null}
        testID="plan-yearly"
      />
      <PlanCard
        on={plan === 'monthly'}
        onPress={() => onPick('monthly')}
        name="Monthly"
        sub={plans.monthly.trial ? `${trialNoun(plans.monthly.trial)} free` : 'No free trial'}
        price={`${plans.monthly.displayPrice} ${perPeriod(plans.monthly.period)}`}
        per="Billed monthly"
        testID="plan-monthly"
      />
    </View>
  );
}

function PlanCard({
  on,
  onPress,
  name,
  sub,
  price,
  per,
  badge,
  testID,
}: {
  on: boolean;
  onPress: () => void;
  name: string;
  sub: string;
  price: string;
  per: string | null;
  badge?: string | null;
  testID: string;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      accessibilityLabel={[name, badge?.toLowerCase(), sub, price, per].filter(Boolean).join('. ')}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [styles.plan, on ? styles.planOn : styles.planOff, pressed && { opacity: 0.85 }]}
    >
      {badge ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{badge}</Text>
        </View>
      ) : null}
      <View>
        <Text style={styles.planName}>{name}</Text>
        <Text style={[type.secondary, styles.detail]}>{sub}</Text>
      </View>
      <View style={styles.planRight}>
        <Text style={styles.planPrice}>{price}</Text>
        {per ? <Text style={[type.secondary, styles.detail, styles.tabular]}>{per}</Text> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  text: { flex: 1, minWidth: 0 },
  center: { textAlign: 'center' },
  title: { ...unbounded(28, 31, -0.56), color: colors.text },
  firstHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 16, marginTop: 4, minHeight: 92 },
  headMascot: { marginTop: -14, marginRight: -2 },
  endedHead: { alignItems: 'center', marginTop: 55, marginBottom: 62 },
  endedFine: { marginTop: 18, marginBottom: 0 },
  endedSub: { marginTop: 10, paddingHorizontal: 8 },
  endedTitle: { marginTop: 18, ...unbounded(26, 30, -0.52) },
  chip: { marginTop: 0, minHeight: 52, borderRadius: 16, paddingVertical: 8, paddingHorizontal: 14, backgroundColor: tint(colors.good, 0.12), flexDirection: 'row', alignItems: 'center', gap: 12 },
  chipHead: { fontFamily: fonts.manrope800, fontSize: 14, lineHeight: 19, color: colors.good, fontVariant: ['tabular-nums'] },
  chipLine: { fontFamily: fonts.manrope600, fontSize: 13, lineHeight: 18, color: '#C9C8C3', fontVariant: ['tabular-nums'] },
  benefits: { marginTop: GAP, gap: 6, paddingHorizontal: 4 },
  benefit: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 28 },
  benefitText: { flex: 1, fontFamily: fonts.manrope700, fontSize: 15, lineHeight: 20, color: colors.text },
  loading: { height: 220, alignItems: 'center', justifyContent: 'center' },
  unavailable: { marginTop: GAP },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  detail: { marginTop: 2 },
  timeline: { marginTop: GAP, minHeight: 97, borderRadius: 18, backgroundColor: colors.surface, paddingVertical: 14, paddingHorizontal: 16, justifyContent: 'center' },
  track: { position: 'absolute', left: 29, right: 29, top: 26, height: 3, borderRadius: 999, backgroundColor: colors.line },
  steps: { flexDirection: 'row', justifyContent: 'space-between' },
  stepCol: { flex: 1 },
  // A 4 px ring of the card's colour cuts the track around each dot.
  stepDot: { width: 34, height: 34, margin: -4, borderRadius: 999, borderWidth: 4, borderColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  stepDate: { marginTop: 8, fontFamily: fonts.manrope800, fontSize: 13, lineHeight: 18, color: colors.text, fontVariant: ['tabular-nums'] },
  stepWhat: { fontFamily: fonts.manrope600, fontSize: 12, lineHeight: 16, color: colors.muted },
  // The badge rides 11 px above the first card, so the gap above the cards counts from it.
  plans: { marginTop: GAP + 11, gap: 10 },
  plan: { minHeight: 68, borderRadius: 18, paddingVertical: 14, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  planOn: { backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.text },
  planOff: { borderWidth: 1.5, borderColor: colors.line },
  badge: { position: 'absolute', left: 14, top: -11, height: 22, paddingHorizontal: 9, borderRadius: 999, backgroundColor: colors.good, justifyContent: 'center' },
  badgeText: { fontFamily: fonts.manrope800, fontSize: 11, letterSpacing: 0.66, color: colors.ink },
  planName: { fontFamily: fonts.manrope800, fontSize: 16, lineHeight: 21, color: colors.text },
  planRight: { alignItems: 'flex-end' },
  planPrice: { fontFamily: fonts.manrope800, fontSize: 17, lineHeight: 22, color: colors.text, fontVariant: ['tabular-nums'] },
  tabular: { fontVariant: ['tabular-nums'] },
  fine: { marginBottom: 20, paddingHorizontal: 4, textAlign: 'center', fontFamily: fonts.manrope600, fontSize: 13, lineHeight: 19, color: colors.muted, fontVariant: ['tabular-nums'] },
  links: { marginTop: 14, height: 24, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 22 },
  link: { fontFamily: fonts.manrope700, fontSize: 13, color: colors.muted },
});
