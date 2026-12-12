/**
 * The privacy policy or the terms (approved M6 boards 13b and 13c): the date, the short version,
 * then each question with its one-line answer. The policy's one switch turns usage and crash
 * reports on and off, for real (src/data/telemetry.ts).
 */
import { StyleSheet, View } from 'react-native';

import { updatedLine, type LegalDoc, type LegalSwitch } from '../../core/legal';
import { useShareReports } from '../../data/telemetry';
import { Card, Row } from '../../ui/components';
import { Toggle } from '../../ui/parts';
import { BarPage } from '../../ui/BarPage';
import { type } from '../../ui/theme';
import { QuestionRow, ShortVersion, topicHref } from './LegalParts';
import { Text } from '../../ui/Text';

export function LegalDocPage({ doc }: { doc: LegalDoc }) {
  return (
    <BarPage title={doc.bar} testID={`legal-${doc.id}`}>
      <Text kind="body" style={type.secondary}>{updatedLine()}</Text>
      <View style={styles.short}>
        <ShortVersion points={doc.short} />
      </View>
      <Card style={styles.card}>
        {doc.rows.map((r, i) =>
          r.kind === 'switch' ? (
            <SharingRow key={r.id} row={r} first={i === 0} />
          ) : (
            <QuestionRow
              key={r.id}
              first={i === 0}
              question={r.question}
              answer={r.answer}
              href={topicHref(r.id, r.page)}
              testID={`legal-row-${r.id}`}
            />
          ),
        )}
      </Card>
    </BarPage>
  );
}

function SharingRow({ row, first }: { row: LegalSwitch; first: boolean }) {
  const [on, setOn] = useShareReports();
  return (
    <Row first={first} height={58}>
      <View style={styles.text}>
        <Text kind="body" style={type.rowTitle}>{row.question}</Text>
        <Text kind="body" style={[type.secondary, styles.answer]}>{row.answer}</Text>
      </View>
      <Toggle value={on} onChange={setOn} label={row.question} testID="share-reports" />
    </Row>
  );
}

const styles = StyleSheet.create({
  short: { marginTop: 12 },
  card: { marginTop: 14 },
  text: { flex: 1, minWidth: 0 },
  answer: { marginTop: 2 },
});
