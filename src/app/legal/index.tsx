/**
 * Privacy, terms and disclosures (approved M6 board 13a), from Profile. Its two documents are
 * also reachable from the paywall, so they open before a plan is bought.
 */
import { type Href } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { DISCLOSURES, LEGAL_HUB } from '../../core/legal';
import { LegalTint, TONES, type LegalGlyph } from '../../features/legal/LegalIcon';
import { BarPage } from '../../ui/BarPage';
import { Card, Row } from '../../ui/components';
import { Chevron, PressRow } from '../../ui/parts';
import { colors, type, unbounded } from '../../ui/theme';
import { nav } from '../../ui/nav';
import { Text } from '../../ui/Text';

export default function Legal() {
  return (
    <BarPage title="Legal" testID="legal">
      <Text kind="title" style={styles.title} accessibilityRole="header">
        {LEGAL_HUB.title}
      </Text>
      <Text kind="body" style={[type.body, styles.lede]}>{LEGAL_HUB.lede}</Text>
      <Card style={styles.card}>
        <HubRow first glyph="shield" {...LEGAL_HUB.privacy} href="/legal/privacy" testID="open-privacy" />
        <HubRow glyph="doc" {...LEGAL_HUB.terms} href="/legal/terms" testID="open-terms" />
        <HubRow glyph="book" {...LEGAL_HUB.method} href="/methodology" testID="open-method" />
      </Card>
      <Text kind="label" style={[type.label, styles.section]}>DISCLOSURES</Text>
      <Card style={styles.cardAfterLabel}>
        {DISCLOSURES.map((d, i) => (
          <Row key={d.id} first={i === 0} height={62}>
            <LegalTint glyph={d.icon} color={TONES[d.tone]} alpha={0.14} size={36} iconSize={18} strokeWidth={2} />
            <View style={styles.text}>
              <Text kind="body" style={type.rowTitle}>{d.title}</Text>
              <Text kind="body" style={[type.secondary, styles.detail]}>{d.body}</Text>
            </View>
          </Row>
        ))}
      </Card>
    </BarPage>
  );
}

function HubRow({ glyph, title, detail, href, first, testID }: { glyph: LegalGlyph; title: string; detail: string; href: Href; first?: boolean; testID: string }) {
  return (
    <PressRow first={first} height={62} role="link" label={title} onPress={() => nav.push(href)} testID={testID}>
      <LegalTint glyph={glyph} color={colors.muted} alpha={0.12} size={36} iconSize={18} strokeWidth={2} />
      <View style={styles.text}>
        <Text kind="body" style={type.rowTitle}>{title}</Text>
        <Text kind="body" style={type.secondary}>{detail}</Text>
      </View>
      <Chevron />
    </PressRow>
  );
}

const styles = StyleSheet.create({
  // The board sets the hub's heading 6 pt lower than the documents' first line.
  title: { marginTop: 6, ...unbounded(22, 26, -0.44), color: colors.text },
  lede: { marginTop: 8 },
  card: { marginTop: 18 },
  section: { marginTop: 22 },
  cardAfterLabel: { marginTop: 8 },
  text: { flex: 1, minWidth: 0 },
  detail: { marginTop: 2 },
});
