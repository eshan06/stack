/**
 * Approved design 1: what the scanner reads. Food and Supplement pick the lookup; Label opens
 * the label-photo flow for a product with no barcode to scan.
 */
import { Pressable, StyleSheet, View } from 'react-native';

import type { ScanMode } from '../../data/AppState';
import { colors, fonts } from '../../ui/theme';
import { Text } from '../../ui/Text';

export function ModeSwitch({ mode, onMode, onLabel, bottom }: { mode: ScanMode; onMode: (m: ScanMode) => void; onLabel: () => void; bottom: number }) {
  const seg = (name: string, on: boolean, onPress: () => void, testID: string) => (
    <Pressable
      key={name}
      accessibilityRole="tab"
      accessibilityState={{ selected: on }}
      // Like the tab bar: the 44 px switch has no room for "Supplement" at the large text sizes,
      // so its labels keep their size and a long press shows them large instead.
      accessibilityShowsLargeContentViewer
      accessibilityLargeContentTitle={name}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [styles.seg, on && styles.on, pressed && !on && { opacity: 0.7 }]}
    >
      <Text kind="tab" style={[styles.text, on && styles.textOn]}>{name}</Text>
    </Pressable>
  );
  return (
    <View accessibilityRole="tablist" accessibilityLabel="What are you scanning" style={[styles.bar, { bottom }]}>
      {seg('Food', mode === 'food', () => onMode('food'), 'mode-food')}
      {seg('Supplement', mode === 'supplement', () => onMode('supplement'), 'mode-supplement')}
      {seg('Label', false, onLabel, 'mode-label')}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: 40,
    right: 40,
    height: 44,
    padding: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.10)',
    flexDirection: 'row',
    gap: 4,
  },
  seg: { flex: 1, borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  on: { backgroundColor: colors.text },
  text: { fontFamily: fonts.manrope700, fontSize: 14, color: colors.text },
  textOn: { fontFamily: fonts.manrope800, color: colors.ink },
});
