/** How a notification will look (approved M6 board 7, M7 board 1): the app's icon, its name, the time, the text. */
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { Mascot } from '../../ui/Mascot';
import { colors, fonts, type } from '../../ui/theme';
import { Text } from '../../ui/Text';

export function NotificationPreview({
  title,
  body,
  when,
  label = `The reminder, on ${when}`,
  style,
  testID = 'reminder-preview',
}: {
  title: string;
  body: string;
  when: string;
  /** What VoiceOver says before the text. */
  label?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  return (
    <View style={[styles.card, style]} accessible accessibilityLabel={previewLabel(label, title, body)} testID={testID}>
      <View style={styles.icon}>
        <Mascot width={30} />
      </View>
      <View style={styles.text}>
        <View style={styles.head}>
          <Text kind="body" style={styles.app}>stack</Text>
          <Text kind="body" style={[type.secondary, styles.when]}>{when}</Text>
        </View>
        <Text kind="body" style={styles.title}>{title}</Text>
        <Text kind="body" style={styles.body}>{body}</Text>
      </View>
    </View>
  );
}

/** What VoiceOver reads: the label, then the title as a sentence (one full stop, never two), then the body. */
export function previewLabel(label: string, title: string, body: string): string {
  return `${label}: ${/[.!?]$/.test(title) ? title : `${title}.`} ${body}`;
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 22, backgroundColor: colors.surface },
  icon: { width: 38, height: 38, borderRadius: 9, backgroundColor: colors.background, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'flex-end', overflow: 'hidden' },
  text: { flex: 1, minWidth: 0 },
  head: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  app: { fontFamily: fonts.manrope800, fontSize: 15, lineHeight: 20, color: colors.text },
  when: { fontSize: 12 },
  title: { marginTop: 2, fontFamily: fonts.manrope800, fontSize: 14, lineHeight: 20, color: colors.text },
  body: { fontFamily: fonts.manrope600, fontSize: 14, lineHeight: 20, color: colors.soft },
});
