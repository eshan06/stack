/** The rounded card a chart sits in on onboarding's proof screens (approved onboarding v2 boards 6, 8 and 10). */
import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors } from '../../ui/theme';

export function ChartCard({ children, style, testID }: { children: ReactNode; style?: StyleProp<ViewStyle>; testID?: string }) {
  return (
    <View style={[styles.card, style]} testID={testID}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: 24, backgroundColor: colors.surface, paddingTop: 16, paddingHorizontal: 16, paddingBottom: 18 },
});
