/**
 * Approved design 1a: why the camera is needed, shown before the phone's own prompt. One neutral
 * button, "Continue", always opens that prompt, whose Don't Allow is the way to say no (Apple's
 * guideline 5.1.1(iv); approved App Store fixes board b06): no "Allow" wording, no skip.
 */
import { StyleSheet, View } from 'react-native';

import { Brackets, Card, PillButton, Row, RowText, TintIcon } from '../../ui/components';
import type { IconName } from '../../ui/Icon';
import { Mascot } from '../../ui/Mascot';
import { colors, type, unbounded } from '../../ui/theme';
import { Text } from '../../ui/Text';
import { Frame } from '../onboarding/Frame';

const PROMISES: { icon: IconName; title: string; detail: string }[] = [
  { icon: 'barcode', title: 'Reads barcodes and labels', detail: 'Only the number or the label text goes out.' },
  { icon: 'cameraOff', title: 'No photos kept, no video', detail: 'Label photos are read here, then deleted.' },
  { icon: 'toggle', title: 'Yours to switch off', detail: "Any time, in your phone's Settings." },
];

export function CameraPermission({ onContinue }: { onContinue: () => void }) {
  // The onboarding frame pins Continue to the bottom: on an iPhone SE the card reaches the
  // screen's foot, and a button below it would need a scroll nobody knows to make.
  return (
    <Frame testID="camera-permission" footer={<PillButton label="Continue" onPress={onContinue} testID="allow-camera" />}>
      <View style={styles.header}>
        <Text kind="title" style={type.wordmark} accessibilityRole="header">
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
        <Text kind="display" style={styles.title} accessibilityRole="header">
          Show me the label.{'\n'}I need the camera.
        </Text>
        <Text kind="body" style={[type.body, styles.lede]}>Point it at a bar or a tub and I score the protein in about two seconds.</Text>
      </View>

      <Card style={styles.card}>
        {PROMISES.map((p, i) => (
          <Row key={p.title} first={i === 0} height={58}>
            <TintIcon icon={p.icon} />
            <RowText title={p.title} detail={p.detail} />
          </Row>
        ))}
      </Card>
    </Frame>
  );
}

const styles = StyleSheet.create({
  header: { height: 44, alignItems: 'center', justifyContent: 'center' },
  // Mockup: brackets 184 by 196 at top 118, mascot 132 wide 18 px inside them.
  art: { marginTop: 22, alignSelf: 'center', width: 184, height: 196 },
  mascot: { position: 'absolute', top: 18, left: 0, right: 0, alignItems: 'center' },
  copy: { marginTop: 20, paddingHorizontal: 8 },
  title: { ...unbounded(28, 32, -0.56), color: colors.text },
  lede: { marginTop: 14 },
  card: { marginTop: 14 },
});
