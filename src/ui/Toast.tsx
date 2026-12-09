/**
 * A short confirmation over the bottom of the screen, with one action such as Undo
 * (milestone 5 boards 4c and 6b). It hides itself after a few seconds; a new message restarts
 * the wait.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';

import { TintIcon } from './components';
import type { IconName } from './Icon';
import { colors, fonts, layout, pillBox, type } from './theme';
import { Text } from './Text';

export type ToastMessage = {
  title: string;
  detail: string;
  icon: IconName;
  color: string;
  action?: { label: string; onPress: () => void };
};

const SHOW_MS = 5000;

/** The message on screen, and the call that shows a new one. */
export function useToast(): [(ToastMessage & { id: number }) | null, (message: ToastMessage | null) => void] {
  const [message, setMessage] = useState<(ToastMessage & { id: number }) | null>(null);
  const next = useRef(0);
  const show = useCallback((m: ToastMessage | null) => setMessage(m ? { ...m, id: ++next.current } : null), []);
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(null), SHOW_MS);
    return () => clearTimeout(timer);
  }, [message]);
  return [message, show];
}

export function Toast({ message, bottom, testID = 'toast' }: { message: (ToastMessage & { id: number }) | null; bottom: number; testID?: string }) {
  if (!message) return null;
  return (
    <Animated.View
      key={message.id}
      entering={FadeInDown.duration(180)}
      exiting={FadeOutDown.duration(160)}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[styles.toast, { bottom }]}
      testID={testID}
    >
      <TintIcon icon={message.icon} color={message.color} alpha={0.18} size={36} iconSize={18} strokeWidth={2.6} />
      <View style={styles.text}>
        {/* Both lines wrap, never truncate: the detail can run long on a narrow phone or at a large text size. */}
        <Text kind="body" style={type.rowTitle}>{message.title}</Text>
        <Text kind="body" style={[type.secondary, styles.tabular]}>{message.detail}</Text>
      </View>
      {message.action ? (
        <Pressable
          accessibilityRole="button"
          onPress={message.action.onPress}
          hitSlop={6}
          testID={`${testID}-action`}
          style={({ pressed }) => [styles.action, pressed && { opacity: 0.7 }]}
        >
          <Text kind="body" style={styles.actionText}>{message.action.label}</Text>
        </Pressable>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  toast: {
    position: 'absolute',
    left: layout.side,
    right: layout.side,
    paddingVertical: 11,
    paddingLeft: 13,
    paddingRight: 11,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#45474D',
    backgroundColor: colors.surface2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    shadowColor: '#000',
    shadowOpacity: 0.5,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 16 },
  },
  text: { flex: 1, minWidth: 0 },
  tabular: { fontVariant: ['tabular-nums'] },
  action: { ...pillBox(36, { fontSize: 14 }), paddingHorizontal: 14, borderRadius: 999, backgroundColor: 'rgba(242,241,238,0.10)', justifyContent: 'center' },
  actionText: { fontFamily: fonts.manrope800, fontSize: 14, color: colors.text },
});
