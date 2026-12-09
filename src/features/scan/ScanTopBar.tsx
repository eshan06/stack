import { StyleSheet, View } from 'react-native';
import { IconButton } from '../../ui/components';
import { layout, type } from '../../ui/theme';
import { nav } from '../../ui/nav';
import { Text } from '../../ui/Text';

/** Back to where the scanner was opened from, or Home when it was opened by a link. */
export function closeScanner() {
  void nav.back('/');
}

/** Wordmark between two 44 px buttons: Close scanner on the left and the flash on the right. */
export function ScanTopBar({
  top,
  torchOn,
  onToggleTorch,
  torchDisabled,
  onClose,
}: {
  top: number;
  torchOn?: boolean;
  onToggleTorch?: () => void;
  torchDisabled?: boolean;
  /** Left out while a lookup is running, so the button shows disabled. */
  onClose?: () => void;
}) {
  return (
    <View style={[styles.bar, { top }]}>
      <IconButton icon="close" label="Close scanner" strokeWidth={2.2} onPress={onClose} disabled={!onClose} testID="close-scanner" />
      <Text kind="title" style={type.wordmark} accessibilityRole="header">
        stack
      </Text>
      <IconButton
        icon="flash"
        label={torchOn ? 'Turn flash off' : 'Turn flash on'}
        onPress={onToggleTorch}
        disabled={torchDisabled}
        testID="toggle-flash"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: layout.side,
    right: layout.side,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});
