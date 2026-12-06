import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { colors } from '../../ui/theme';

/**
 * The dark glow behind the scanner frame when there is no camera picture to show
 * (camera off, or a lookup opened from a link). CSS in the mockup:
 * radial-gradient(90% 60% at 50% 34%, #26272B 0%, #1A1B1E 55%, #121315 100%).
 */
export function NoCameraBackdrop() {
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.cameraBase }]}>
      <Svg width="100%" height="100%">
        <Defs>
          <RadialGradient id="glow" cx="50%" cy="34%" rx="90%" ry="60%" fx="50%" fy="34%">
            <Stop offset="0" stopColor="#26272B" />
            <Stop offset="0.55" stopColor="#1A1B1E" />
            <Stop offset="1" stopColor={colors.cameraBase} />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#glow)" />
      </Svg>
    </View>
  );
}

/** Fades the camera into the background over the bottom 300 px. */
export function BottomFade() {
  return (
    <LinearGradient
      pointerEvents="none"
      colors={['rgba(28,29,32,0)', 'rgba(28,29,32,0.9)', colors.background]}
      locations={[0, 0.45, 1]}
      style={styles.fade}
    />
  );
}

const styles = StyleSheet.create({
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 300 },
});
