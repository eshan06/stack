/**
 * Contract: re-rendering a native-stack screen with equal props must not detach the listeners on
 * the screen's Animated.Values. React Native detaches them when an animated prop or ref changes
 * identity, and a native transition update arriving in between logs "no listeners registered".
 * Prevented by the patches in patches/. Oracle: React Native's own Animated.Value listener API.
 */
import { act } from 'react';
import { Animated } from 'react-native';
// Metro resolves the package through its "react-native" field (src/); jest would pick lib/, so import src.
import Screen from 'react-native-screens/src/components/Screen';
import { createRoot } from 'test-renderer';

const screen = () => (
  <Screen
    isNativeStack
    activityState={2}
    sheetAllowedDetents={[0.5, 1]}
    gestureResponseDistance={{ start: 1, end: 2, top: 3, bottom: 4 }}
    onComponentRef={() => {}}
  />
);

describe('native-stack screen listeners', () => {
  afterEach(() => jest.restoreAllMocks());

  it('keeps its listeners across re-renders with equal props, and drops them on unmount', async () => {
    const detached = jest.spyOn(Animated.Value.prototype, 'removeListener');
    const root = createRoot();
    await act(async () => root.render(screen()));
    const base = detached.mock.calls.length;
    await act(async () => root.render(screen()));
    await act(async () => root.render(screen()));
    expect(detached.mock.calls.length).toBe(base);
    await act(async () => root.unmount());
    expect(detached.mock.calls.length).toBeGreaterThan(base);
  });
});
