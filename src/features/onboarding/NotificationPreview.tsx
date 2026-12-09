/** How the trial reminder will look (approved M6 board 7): the app's icon, its name, the time, the text. */
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { Mascot } from '../../ui/Mascot';
import { colors, fonts, type } from '../../ui/theme';

export function NotificationPreview({ title, body, when, style }: { title: string; body: string; when: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View
      style={[styles.card, style]}
      accessible
      accessibilityLabel={`The reminder, on ${when}: ${title}. ${body}`}
      testID="reminder-preview"
    >
      <View style={styles.icon}>
        <Mascot width={30} />
      </View>
      <View style={styles.text}>
        <View style={styles.head}>
          <Text style={styles.app}>stack</Text>
          <Text style={[type.secondary, styles.when]}>{when}</Text>
        </View>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.body}>{body}</Text>
      </View>
    </View>
  );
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
