/**
 * Signing in from a sheet (approved accounts boards 6 and 15), with Save your progress's two
 * buttons:
 * - from Profile, for someone who skipped: what is on the phone is backed up, and Not now closes it;
 * - from Welcome's "Already have an account?" on a new phone: the account's backup comes back
 *   (Bringing your stack back), or Nothing saved yet says there is none. Restore a purchase moved
 *   in here from Welcome.
 * Each is its own route, behind its own gate: Profile's in the app, Welcome's in onboarding.
 */
import { Pressable, StyleSheet, View } from 'react-native';

import { useRestore } from '../onboarding/useRestore';
import { Sheet } from '../../ui/Sheet';
import { Toast } from '../../ui/Toast';
import { colors, fonts, type, unbounded } from '../../ui/theme';
import { SAVE_LINE } from './accountCopy';
import { SignInButtons } from './SignInButtons';
import { useSignIn } from './useSignIn';
import { nav } from '../../ui/nav';
import { Text } from '../../ui/Text';

export function SignInSheet({ from }: { from: 'profile' | 'welcome' }) {
  const welcome = from === 'welcome';
  const restore = useRestore('welcome');
  const { signIn, busy, toast } = useSignIn(from, (result, provider) => {
    if (!welcome) {
      nav.back();
    } else if (result.kind === 'signed-in' && result.backup) {
      nav.replace('/restoring');
    } else {
      nav.replace({ pathname: '/nothing-saved', params: { provider } });
    }
  });

  return (
    <Sheet
      label={welcome ? 'Get your stack back' : 'Save your progress'}
      testID="sign-in-sheet"
      toast={<Toast message={toast ?? restore.toast} bottom={12} />}
    >
      <Text kind="title" style={styles.title} accessibilityRole="header">
        {welcome ? 'Get your stack back.' : 'Save your progress.'}
      </Text>
      <Text kind="body" style={[type.body, styles.sub]}>{welcome ? 'Sign in the same way you did before.' : SAVE_LINE}</Text>
      <View style={styles.buttons}>
        <SignInButtons busy={busy || restore.restoring} onPress={signIn} />
      </View>
      <Pressable
        accessibilityRole="button"
        onPress={welcome ? restore.restore : () => nav.back()}
        disabled={busy || restore.restoring}
        hitSlop={10}
        testID={welcome ? 'restore' : 'not-now'}
        style={({ pressed }) => [styles.link, (pressed || restore.restoring) && { opacity: 0.6 }]}
      >
        <Text kind="body" style={styles.linkText}>{welcome ? (restore.restoring ? 'Restoring' : 'Restore a purchase instead') : 'Not now'}</Text>
      </Pressable>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  title: { marginTop: 18, ...unbounded(22, 26, -0.44), color: colors.text },
  sub: { marginTop: 8 },
  buttons: { marginTop: 28 },
  link: { marginTop: 18, minHeight: 24, alignSelf: 'center', justifyContent: 'center' },
  linkText: { fontFamily: fonts.manrope700, fontSize: 15, color: colors.soft, textAlign: 'center' },
});
