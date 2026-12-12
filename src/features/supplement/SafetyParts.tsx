/** Pieces the supplement result and the check sheets share (approved designs 5 and 6). */
import { Linking, StyleSheet, View } from 'react-native';

import type { Source, SafetyStatus } from '../../core/rules';
import { Icon, type IconName } from '../../ui/Icon';
import { PressRow } from '../../ui/parts';
import { colors, fonts, pillBox, tint, type } from '../../ui/theme';
import { Text } from '../../ui/Text';

const LOOK: Record<SafetyStatus, { color: string; icon: IconName; badge: string }> = {
  pass: { color: colors.good, icon: 'check', badge: 'PASSED' },
  caution: { color: colors.caution, icon: 'exclaim', badge: 'WORTH A LOOK' },
  fail: { color: colors.bad, icon: 'x', badge: 'NOT PASSED' },
  none: { color: colors.muted, icon: 'question', badge: 'NO PUBLIC RESULTS' },
  published: { color: colors.muted, icon: 'external', badge: 'RESULTS PUBLISHED' },
};

export const statusColor = (s: SafetyStatus) => LOOK[s].color;

export function StatusIcon({ status, size = 34, iconSize = 18 }: { status: SafetyStatus; size?: number; iconSize?: number }) {
  const { color, icon } = LOOK[status];
  return (
    <View style={[styles.icon, { width: size, height: size, backgroundColor: tint(color, 0.16) }]}>
      <Icon name={icon} size={iconSize} color={color} strokeWidth={status === 'published' ? 2.2 : 2.8} />
    </View>
  );
}

export function StatusBadge({ status }: { status: SafetyStatus }) {
  const { color, badge } = LOOK[status];
  return (
    <View style={[styles.badge, { backgroundColor: tint(color, 0.16) }]}>
      <Text kind="label" style={[styles.badgeText, { color }]}>{badge}</Text>
    </View>
  );
}

function host(url: string): string {
  return url.replace(/^https?:\/\//, '').replace(/^www\./, '').split('/')[0];
}

/** "Detail · site", unless the detail already names a site. */
export function sourceDetail(source: Source): string {
  if (!source.detail) return host(source.url);
  return /\b[a-z0-9-]+\.(com|org|gov|net|edu)\b/.test(source.detail) ? source.detail : `${source.detail} · ${host(source.url)}`;
}

export function SourceRow({ source, first, testID }: { source: Source; first: boolean; testID?: string }) {
  return (
    <PressRow
      first={first}
      height={58}
      role="link"
      label={`${source.title}. Opens ${host(source.url)}`}
      onPress={() => void Linking.openURL(source.url)}
      testID={testID}
    >
      <View style={styles.text}>
        <Text kind="body" style={type.rowTitle}>{source.title}</Text>
        <Text kind="body" style={type.secondary}>{sourceDetail(source)}</Text>
      </View>
      <Icon name="external" size={16} color={colors.muted} />
    </PressRow>
  );
}

const styles = StyleSheet.create({
  icon: { borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  badge: { ...pillBox(24, { fontSize: 11 }), paddingHorizontal: 10, borderRadius: 999, justifyContent: 'center', alignSelf: 'flex-start' },
  badgeText: { fontFamily: fonts.manrope800, fontSize: 11, letterSpacing: 0.88 },
  text: { flex: 1, minWidth: 0 },
});
