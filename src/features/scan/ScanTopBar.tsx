import { StyleSheet, Text, View } from 'react-native';

import { IconButton } from '../../ui/components';
import { layout, type } from '../../ui/theme';

/**
 * Wordmark between two 44 px buttons. Milestone 1 has no Home screen to close to, so the
 * left slot is an empty spacer that keeps the wordmark centered.
 */
export function ScanTopBar({
  top,
  torchOn,
  onToggleTorch,
  torchDisabled,
}: {
  top: number;
  torchOn?: boolean;
  onToggleTorch?: () => void;
  torchDisabled?: boolean;
}) {
  return (
    <View style={[styles.bar, { top }]}>
      <View style={styles.spacer} />
      <Text style={type.wordmark} accessibilityRole="header">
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
  spacer: { width: layout.iconButton, height: layout.iconButton },
});
