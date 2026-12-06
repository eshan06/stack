import { StyleSheet, Text, View } from 'react-native';

import { IconButton } from '../../ui/components';
import { layout, type } from '../../ui/theme';

/**
 * Wordmark between two 44 px buttons: Profile on the left (until Home arrives in milestone 5)
 * and the flash on the right.
 */
export function ScanTopBar({
  top,
  torchOn,
  onToggleTorch,
  torchDisabled,
  onProfile,
}: {
  top: number;
  torchOn?: boolean;
  onToggleTorch?: () => void;
  torchDisabled?: boolean;
  onProfile?: () => void;
}) {
  return (
    <View style={[styles.bar, { top }]}>
      <IconButton icon="user" label="Profile and settings" onPress={onProfile} disabled={!onProfile} testID="open-profile" />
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
});
