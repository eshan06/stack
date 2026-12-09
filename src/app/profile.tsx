/**
 * Profile and settings (approved design 6a, and M6 board 12), opened from Home: the plan, which
 * opens Subscription, the avoid list, the method, reporting a problem, where data comes from,
 * privacy and terms, and deleting the phone's data.
 */
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { planOf } from '../core/plans';
import { useAccess } from '../data/Access';
import { profileLines } from '../features/onboarding/planCopy';
import { methodVersion } from '../core/rules';
import { APP_VERSION } from '../data/api';
import { useAppState } from '../data/AppState';
import { formatDate } from '../core/methodology';
import { ScanLogProbe } from '../features/profile/ScanLogProbe';
import { Card } from '../ui/components';
import { Mascot } from '../ui/Mascot';
import { Page } from '../ui/Page';
import { Chevron, NavRow, PressRow } from '../ui/parts';
import { type } from '../ui/theme';

export default function Profile() {
  const { rules, isAvoiding } = useAppState();
  const { entitlement, plans } = useAccess();
  const [now] = useState(() => Date.now());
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
    <Page title="Profile" back="Back" testID="profile">
      <ScanLogProbe />
      <Card style={styles.intro}>
        <PressRow first onPress={() => router.push('/subscription')} label={`${plan.title}. ${plan.detail} Opens Subscription`} testID="open-subscription" style={styles.introRow}>
          <Mascot width={52} face="shades" />
          <View style={styles.text}>
            <Text style={type.rowTitle}>{plan.title}</Text>
            <Text style={[type.secondary, styles.introDetail]}>{plan.detail}</Text>
          </View>
          <Chevron />
        </PressRow>
      </Card>

      <Text style={[type.label, styles.section]}>YOUR SCORE</Text>
      <Card style={styles.card}>
        <NavRow
          first
          icon="ban"
          title="Avoid list"
          detail={avoidDetail}
          value={changes ? `${changes} on` : 'None'}
          onPress={() => router.push('/avoid-list')}
          testID="open-avoid-list"
        />
      </Card>

      <Text style={[type.label, styles.section]}>THE METHOD</Text>
      <Card style={styles.card}>
        <NavRow
          first
          icon="book"
          title="How we score"
          detail={`Method v${methodVersion(rules)}, public`}
          onPress={() => router.push('/methodology')}
          testID="open-method"
        />
        <NavRow
          icon="flag"
          title="Report a problem"
          detail="Wrong data or a score you doubt"
          onPress={() => router.push('/report')}
        />
      </Card>

      <Text style={[type.label, styles.section]}>YOUR DATA</Text>
      <Card style={styles.card}>
        <NavRow
          first
          icon="database"
          title="Where data comes from"
          detail="USDA, Open Food Facts, NIH"
          onPress={() => router.push({ pathname: '/methodology', params: { at: 'data' } })}
        />
        <NavRow
          icon="shield"
          title="Privacy, terms and disclosures"
          detail="What leaves this phone, and why"
          onPress={() => router.push('/legal')}
          testID="open-legal"
        />
        <NavRow
          danger
          icon="trash"
          title="Delete my data"
          detail="Avoid list, settings and scan history"
          onPress={() => router.push('/delete-data')}
          testID="delete-data"
        />
      </Card>

      <Text style={[type.secondary, styles.version]}>
        stack {APP_VERSION} · rules v{methodVersion(rules)}, updated {formatDate(rules.updated)}
      </Text>
    </Page>
  );
}

const styles = StyleSheet.create({
  text: { flex: 1, minWidth: 0 },
  intro: { marginTop: 18, paddingVertical: 2 },
  introRow: { gap: 14 },
  introDetail: { marginTop: 2, lineHeight: 18 },
  section: { marginTop: 22 },
  card: { marginTop: 8 },
  version: { marginTop: 18, textAlign: 'center', fontVariant: ['tabular-nums'] },
});
