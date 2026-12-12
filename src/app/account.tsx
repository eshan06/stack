/**
 * Account (approved accounts boards 8 and 9), from Profile's account row: what is backed up and
 * when, who it is signed in with, then Sign out and Delete account, each its own sheet.
 */
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { PROVIDER_NAMES } from '../core/account';
import { useAccount } from '../data/account/Account';
import { backupHead } from '../features/account/accountCopy';
import { ProviderBadge } from '../features/account/SignInButtons';
import { BarPage } from '../ui/BarPage';
import { Card, Row } from '../ui/components';
import { Mascot } from '../ui/Mascot';
import { Badge, NavRow } from '../ui/parts';
import { colors, type, unbounded } from '../ui/theme';
import { accountHome } from '../ui/drawnGate';
import { nav, Redirect } from '../ui/nav';
import { Text } from '../ui/Text';

export default function Account() {
  const account = useAccount();
  const [now] = useState(() => Date.now());
  // Signed out from another screen (Delete my data) while this one was underneath.
  if (account.status !== 'signed-in') return <Redirect href={accountHome()} />;
  const backedUp = account.backedUpAt !== null;

  return (
    <BarPage title="Account" testID="account">
      <View
        style={styles.status}
        testID="account-status"
        accessible
        accessibilityLabel={`${backedUp ? 'Backed up' : 'Not backed up yet'}. ${backupHead(account.backedUpAt, now)} Your stack, scan history, avoid list and settings.`}
      >
        <View style={styles.text}>
          <View style={styles.badge}>
            <Badge text={backedUp ? 'BACKED UP' : 'NOT YET'} color={backedUp ? colors.good : colors.caution} />
          </View>
          <Text kind="title" style={styles.head}>{backupHead(account.backedUpAt, now)}</Text>
          <Text kind="body" style={[type.secondary, styles.line]}>Your stack, scan history, avoid list and settings.</Text>
        </View>
        <Mascot width={70} face="shades" />
      </View>

      <Card style={styles.card}>
        <Row first height={62}>
          <ProviderBadge provider={account.provider} />
          <View style={styles.text}>
            <Text kind="body" style={type.rowTitle}>Signed in with {PROVIDER_NAMES[account.provider]}</Text>
            <Text kind="body" style={type.secondary}>Backs up after every change</Text>
          </View>
        </Row>
      </Card>

      <Card style={styles.card}>
        <NavRow
          first
          action
          icon="logout"
          title="Sign out"
          detail="Your stack stays on this phone"
          onPress={() => nav.push('/sign-out')}
          testID="sign-out"
        />
        <NavRow
          danger
          icon="trash"
          title="Delete account"
          detail="Deletes your backup from our server"
          onPress={() => nav.push('/delete-account')}
          testID="delete-account"
        />
      </Card>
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
});
