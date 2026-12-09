/**
 * The full answer behind a question row of the privacy policy or the terms (boards 13b and 13c:
 * "tap one for the full text"), laid out as 13d and 13e are: the question, its one-line answer,
 * then the answer in full.
 */
import { useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet } from 'react-native';

import { findTopic } from '../../core/legal';
import { LegalHeading } from '../../features/legal/LegalParts';
import { BarPage } from '../../ui/BarPage';
import { Card } from '../../ui/components';
import { colors, fonts } from '../../ui/theme';
import { nav } from '../../ui/nav';
import { Text } from '../../ui/Text';

export default function LegalTopic() {
  const { topic: id } = useLocalSearchParams<{ topic: string }>();
  const hit = findTopic(String(id ?? ''));
  // Answers with a page of their own (13d, 13e) are never shown here.
  const found = hit && !hit.topic.page ? hit : null;
  useEffect(() => {
    // A link to a question that no longer exists goes back rather than showing an empty page.
    if (!found) void nav.back();
  }, [found]);
  if (!found) return null;
  const { doc, topic } = found;
  return (
    <BarPage title={doc.bar} testID={`legal-topic-${topic.id}`}>
      <LegalHeading title={topic.question} lede={topic.answer} />
      <Card style={styles.card}>
        {topic.paragraphs.map((p, i) => (
          <Text kind="body" key={p} style={[styles.paragraph, i > 0 && styles.next]}>
            {p}
          </Text>
        ))}
      </Card>
    </BarPage>
  );
}

const styles = StyleSheet.create({
  card: { marginTop: 14, paddingVertical: 16 },
  paragraph: { fontFamily: fonts.manrope600, fontSize: 15, lineHeight: 22, color: colors.text },
  next: { marginTop: 10 },
});
