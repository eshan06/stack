/**
 * Nothing saved yet (approved accounts board 18): Welcome's sign-in found no backup for that
 * Apple ID or Google account. Use another account goes back to the two buttons; Start fresh goes
 * through onboarding, still signed in if that account exists, so what comes next is backed up.
 */
import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { isProvider, type Provider } from '../core/account';
import { useAccount } from '../data/account/Account';
import { nothingSavedLine } from '../features/account/accountCopy';
import { FooterLink, Frame } from '../features/onboarding/Frame';
import { PillButton } from '../ui/components';
import { Mascot } from '../ui/Mascot';
import { colors, type, unbounded } from '../ui/theme';
import { nav } from '../ui/nav';
import { Text } from '../ui/Text';

export default function NothingSaved() {
  const params = useLocalSearchParams<{ provider?: string }>();
  const provider: Provider = isProvider(params.provider) ? params.provider : 'apple';
  const account = useAccount();

  const another = async () => {
    // Signed in to an account with no backup: that one ends here, so the next sign-in is clean.
    if (account.status === 'signed-in') await account.signOut();
    nav.replace('/onboarding/sign-in');
  };

  return (
    <Frame
      testID="nothing-saved"
      footer={
        <>
          <PillButton label="Use another account" onPress={() => void another()} testID="use-another-account" />
          <FooterLink label="Start fresh" onPress={() => nav.replace('/onboarding/gender')} testID="start-fresh" />
        </>
      }
    >
      <View style={styles.block}>
        <Mascot width={120} face="skeptical" />
        <Text kind="title" style={styles.title} accessibilityRole="header">
          Nothing saved yet.
        </Text>
        <Text kind="body" style={[type.body, styles.sub]}>{nothingSavedLine(provider)}</Text>
      </View>
    </Frame>
  );
}

const styles = StyleSheet.create({
  // The board's block, mascot to text, sits 50 above the middle of the space over the pill.
  block: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8, paddingBottom: 96 },
  title: { marginTop: 36, ...unbounded(24, 29, -0.48), color: colors.text, textAlign: 'center' },
  sub: { marginTop: 10, textAlign: 'center', maxWidth: 320 },
});
