/** Home, Stack and Swaps, under the floating tab bar and the scan button (handoff Home A). */
import { Tabs } from 'expo-router/js-tabs';

import { TabBar } from '../../ui/TabBar';
import { colors } from '../../ui/theme';

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.background }, animation: 'none' }}
      tabBar={(props) => <TabBar state={props.state} navigateToTab={props.navigateToTab} />}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="stack" />
      <Tabs.Screen name="swaps" />
    </Tabs>
  );
}
