/**
 * The Scan screen's mascot with its "Show me the label." bubble.
 * Kept as one self-contained piece, so dropping it from Scan is a one-line change there.
 */
import { StyleSheet, Text, View } from 'react-native';

import { Mascot } from './Mascot';
import { colors, fonts } from './theme';

export function ScanMascot({ bottom }: { bottom: number }) {
  return (
    <View pointerEvents="none" style={[styles.wrap, { bottom }]} testID="scan-mascot">
      <Mascot width={92} />
      <View style={styles.bubble}>
        <Text style={styles.bubbleText}>Show me the label.</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // Mockup: mascot 92 by 112 at left 18; bubble at left 120, 18 px below the mascot's top.
  wrap: { position: 'absolute', left: 18, right: 20, flexDirection: 'row', alignItems: 'flex-start' },
  bubble: {
    marginLeft: 10,
    marginTop: 18,
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderBottomLeftRadius: 6,
    backgroundColor: colors.text,
  },
  bubbleText: { fontFamily: fonts.manrope800, fontSize: 15, lineHeight: 20, color: colors.ink },
});
