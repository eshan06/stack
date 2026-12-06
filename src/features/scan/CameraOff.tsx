/** Approved design 1b: the camera was refused or switched off; send the user to Settings. */
import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Brackets, Card, PillButton, Row, SectionLabel } from '../../ui/components';
import { Icon } from '../../ui/Icon';
import { colors, fonts, layout, type } from '../../ui/theme';
import { BottomFade, NoCameraBackdrop } from './backdrops';
import { ScanTopBar } from './ScanTopBar';

const STEPS = ['Tap Open Settings', 'Switch Camera on', 'Come back and scan'];

export function CameraOff({ onOpenSettings }: { onOpenSettings: () => void }) {
  const insets = useSafeAreaInsets();
  const barTop = insets.top + 6;
  return (
    <View style={styles.screen} testID="camera-off">
      <NoCameraBackdrop />
      <BottomFade />
      <ScanTopBar top={barTop} torchDisabled onProfile={() => router.push('/profile')} />

      <View style={[styles.column, { paddingTop: barTop + 44 + 54, paddingBottom: Math.max(insets.bottom - 4, 16) }]}>
        <View style={styles.frame}>
          <Brackets color="rgba(167,168,173,0.45)" style={StyleSheet.absoluteFill} />
          <Icon name="cameraOff" size={32} color={colors.muted} />
          <Text style={type.rowTitle}>Camera is off</Text>
        </View>

        <View style={styles.spacer} />
        <View>
          <SectionLabel>Turn it back on</SectionLabel>
          <Card style={styles.card}>
            {STEPS.map((step, i) => (
              <Row key={step} first={i === 0} height={58}>
                <View style={styles.stepNumber}>
                  <Text style={styles.stepNumberText}>{i + 1}</Text>
                </View>
                <Text style={[type.rowTitle, styles.stepText]}>{step}</Text>
              </Row>
            ))}
          </Card>
        </View>
        <View style={styles.spacer} />

        <PillButton label="Open Settings" onPress={onOpenSettings} testID="open-settings" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.cameraBase },
  column: { flex: 1, paddingHorizontal: layout.side },
  frame: {
    alignSelf: 'center',
    width: layout.bracketBox.width,
    height: layout.bracketBox.height,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  spacer: { flexGrow: 1, minHeight: 20 },
  card: { marginTop: 8 },
  stepNumber: {
    width: 28,
    height: 28,
    borderRadius: 999,
    backgroundColor: colors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepNumberText: { fontFamily: fonts.manrope800, fontSize: 13, color: colors.text },
  stepText: { flex: 1 },
});
