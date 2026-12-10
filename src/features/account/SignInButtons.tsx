/**
 * The two sign-in buttons (approved accounts boards 2, 6 and 15), Apple's first, the same size:
 * Apple asks that its button be no smaller than any other, and Google for about the same size
 * and weight.
 *
 * - Apple: the system's own button (ASAuthorizationAppleIDButton), white, as Apple's guidelines
 *   ask on a dark background, with the capsule corners of our pills. Its logo, words and their
 *   size are Apple's.
 * - Google: Google's pre-approved iOS button, dark theme (fill #131314, 1 px #8E918F stroke), its
 *   logo and words taken from Google's own artwork and scaled up evenly to a 56 tall pill.
 */
import * as AppleAuthentication from 'expo-apple-authentication';
import { Image, Pressable, StyleSheet, View } from 'react-native';

import type { Provider } from '../../core/account';
import { layout } from '../../ui/theme';

const GOOGLE_ART = require('../../../assets/sign-in/google-sign-in.png');
/** Google's artwork is 158 by 32 inside its 44 tall button; ours is 56 tall. */
const GOOGLE_SCALE = 56 / 44;

export function SignInButtons({ onPress, busy }: { onPress: (provider: Provider) => void; busy: boolean }) {
  return (
    <View style={styles.pair} pointerEvents={busy ? 'none' : 'auto'}>
      <View style={busy && styles.busy} testID="sign-in-apple" accessibilityState={{ disabled: busy }}>
        <AppleAuthentication.AppleAuthenticationButton
          buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
          buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.WHITE}
          cornerRadius={layout.pillHeight / 2}
          style={styles.apple}
          onPress={() => onPress('apple')}
        />
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Sign in with Google"
        accessibilityState={{ disabled: busy }}
        onPress={() => onPress('google')}
        testID="sign-in-google"
        style={({ pressed }) => [styles.google, (pressed || busy) && styles.busy]}
      >
        <Image source={GOOGLE_ART} style={styles.googleArt} accessibilityIgnoresInvertColors />
      </Pressable>
    </View>
  );
}

/** The provider's own mark, round, as Account and Profile show it. */
export function ProviderBadge({ provider, size = 36 }: { provider: Provider; size?: number }) {
  const source = provider === 'apple' ? require('../../../assets/sign-in/apple-badge.png') : require('../../../assets/sign-in/google-badge.png');
  return <Image source={source} style={{ width: size, height: size, borderRadius: size / 2 }} accessibilityIgnoresInvertColors />;
}

const styles = StyleSheet.create({
  pair: { gap: 14 },
  apple: { height: layout.pillHeight, width: '100%' },
  google: {
    height: layout.pillHeight,
    borderRadius: layout.pillHeight / 2,
    backgroundColor: '#131314',
    borderWidth: 1,
    borderColor: '#8E918F',
    alignItems: 'center',
    justifyContent: 'center',
  },
  googleArt: { width: 158 * GOOGLE_SCALE, height: 32 * GOOGLE_SCALE },
  busy: { opacity: 0.5 },
});
