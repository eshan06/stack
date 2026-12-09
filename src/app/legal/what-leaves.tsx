/** Privacy: what leaves the phone, who gets it and how long it is kept (approved M6 board 13d). */
import { StyleSheet, View } from 'react-native';

import { PRIVACY, WHAT_LEAVES } from '../../core/legal';
import { Chip, DotRow, LegalHeading } from '../../features/legal/LegalParts';
import { BarPage } from '../../ui/BarPage';
import { Card } from '../../ui/components';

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
    </BarPage>
  );
}

const styles = StyleSheet.create({
  card: { marginTop: 14 },
  chips: { marginTop: 6, flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
