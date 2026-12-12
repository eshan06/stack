/** Terms: what a score is, and isn't (approved M6 board 13e). */
import { StyleSheet, View } from 'react-native';

import { SCORES, TERMS } from '../../core/legal';
import { LegalTint } from '../../features/legal/LegalIcon';
import { DotRow, LegalHeading } from '../../features/legal/LegalParts';
import { BarPage } from '../../ui/BarPage';
import { Card, Row } from '../../ui/components';
import { colors, fonts, type } from '../../ui/theme';
import { Text } from '../../ui/Text';

export default function Scores() {
  return (
    <BarPage title={TERMS.bar} testID="legal-scores">
      <LegalHeading title={SCORES.title} lede={SCORES.lede} />
      <Card style={styles.card}>
        {SCORES.parts.map((p, i) => (
          <DotRow key={p.title} first={i === 0} tone={p.tone} title={p.title} body={p.body} bodyLineHeight={19} />
        ))}
      </Card>
      <Text kind="label" style={[type.label, styles.label]}>{SCORES.isntLabel}</Text>
      <Card style={styles.cardAfterLabel}>
        {SCORES.isnt.map((x, i) => (
          <Row key={x.title} first={i === 0} height={0} style={styles.isntRow}>
            <LegalTint glyph="x" color={colors.muted} alpha={0.12} size={26} iconSize={14} strokeWidth={2.6} />
            <View style={styles.text}>
              <Text kind="body" style={styles.isntTitle}>{x.title}</Text>
              <Text kind="body" style={[type.secondary, styles.isntBody]}>{x.body}</Text>
            </View>
          </Row>
        ))}
      </Card>
    </BarPage>
  );
}

const styles = StyleSheet.create({
  card: { marginTop: 14 },
  label: { marginTop: 18 },
  cardAfterLabel: { marginTop: 8 },
  isntRow: { alignItems: 'flex-start', paddingVertical: 11 },
  text: { flex: 1, minWidth: 0 },
  isntTitle: { fontFamily: fonts.manrope800, fontSize: 14, lineHeight: 19, color: colors.text },
  isntBody: { marginTop: 2 },
});
