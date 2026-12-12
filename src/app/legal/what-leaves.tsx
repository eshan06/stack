/**
 * Privacy: what leaves the phone, who gets it and how long it is kept (approved M6 board 13d), and
 * under the list, that every service named protects it as well as the policy does.
 */
import { StyleSheet, View } from 'react-native';

import { PRIVACY, WHAT_LEAVES } from '../../core/legal';
import { Chip, DotRow, LegalHeading } from '../../features/legal/LegalParts';
import { BarPage } from '../../ui/BarPage';
import { Card } from '../../ui/components';
import { type } from '../../ui/theme';
import { Text } from '../../ui/Text';

export default function WhatLeaves() {
  return (
    <BarPage title={PRIVACY.bar} testID="legal-what-leaves">
      <LegalHeading title={WHAT_LEAVES.title} lede={WHAT_LEAVES.lede} />
      <Card style={styles.card}>
        {WHAT_LEAVES.rows.map((r, i) => (
          <DotRow key={r.what} first={i === 0} tone={r.tone} title={r.what} body={r.why} bodyLineHeight={18}>
            <View style={styles.chips}>
              <Chip text={`To: ${r.to}`} />
              <Chip text={`Kept: ${r.kept}`} />
            </View>
          </DotRow>
        ))}
      </Card>
      <Text kind="body" style={[type.secondary, styles.note]} testID="what-leaves-note">
        {WHAT_LEAVES.note}
      </Text>
    </BarPage>
  );
}

const styles = StyleSheet.create({
  card: { marginTop: 14 },
  chips: { marginTop: 6, flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  note: { marginTop: 14, paddingHorizontal: 4, lineHeight: 19 },
});
