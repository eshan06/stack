/** Approved design 1a: why the camera is needed, shown before the phone's own prompt. */
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Brackets, Card, PillButton, Row, RowText, TintIcon } from '../../ui/components';
import type { IconName } from '../../ui/Icon';
import { Mascot } from '../../ui/Mascot';
import { colors, fonts, layout, type } from '../../ui/theme';

const PROMISES: { icon: IconName; title: string; detail: string }[] = [
  { icon: 'barcode', title: 'Reads barcodes and labels', detail: 'Only the number or the label text goes out.' },
  { icon: 'cameraOff', title: 'No photos kept, no video', detail: 'Label photos are read here, then deleted.' },
  { icon: 'toggle', title: 'Yours to switch off', detail: "Any time, in your phone's Settings." },
];

export function CameraPermission({ onAllow, onNotNow }: { onAllow: () => void; onNotNow: () => void }) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + 6, paddingBottom: Math.max(insets.bottom - 4, 16) }]}
      bounces={false}
      testID="camera-permission"
    >
      <View style={styles.header}>
        <Text style={type.wordmark} accessibilityRole="header">
          stack
        </Text>
      </View>

      <View style={styles.art}>
        <Brackets color={colors.muted} width={184} height={196} arm={32} radius={20} />
        <View style={styles.mascot}>
          <Mascot width={132} />
        </View>
      </View>

      <View style={styles.copy}>
        <Text style={styles.title} accessibilityRole="header">
          Show me the label.{'\n'}I need the camera.
        </Text>
        <Text style={[type.body, styles.lede]}>Point it at a bar or a tub and I score the protein in about two seconds.</Text>
      </View>

      <Card style={styles.card}>
        {PROMISES.map((p, i) => (
          <Row key={p.title} first={i === 0} height={58}>
            <TintIcon icon={p.icon} />
            <RowText title={p.title} detail={p.detail} />
          </Row>
        ))}
      </Card>

      <View style={styles.spacer} />

      <View style={styles.actions}>
        <Text style={[type.secondary, styles.center]}>Your phone asks next. Tap Allow.</Text>
        <PillButton label="Turn on camera" onPress={onAllow} style={styles.fullWidth} testID="allow-camera" />
        <Pressable accessibilityRole="button" onPress={onNotNow} hitSlop={10} testID="camera-not-now">
          <Text style={styles.notNow}>Not now</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { flexGrow: 1, paddingHorizontal: layout.side },
  header: { height: 44, alignItems: 'center', justifyContent: 'center' },
  // Mockup: brackets 184 by 196 at top 118, mascot 132 wide 18 px inside them.
  art: { marginTop: 22, alignSelf: 'center', width: 184, height: 196 },
  mascot: { position: 'absolute', top: 18, left: 0, right: 0, alignItems: 'center' },
  copy: { marginTop: 20, paddingHorizontal: 8 },
  title: { fontFamily: fonts.unbounded600, fontSize: 28, lineHeight: 32, letterSpacing: -0.56, color: colors.text },
  lede: { marginTop: 14 },
  card: { marginTop: 14 },
  spacer: { flexGrow: 1, minHeight: 24 },
  actions: { alignItems: 'center', gap: 16 },
  center: { textAlign: 'center' },
  fullWidth: { alignSelf: 'stretch' },
  notNow: { fontFamily: fonts.manrope700, fontSize: 15, lineHeight: 24, color: colors.text },
});
