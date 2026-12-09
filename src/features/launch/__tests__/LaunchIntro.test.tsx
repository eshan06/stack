import { act } from 'react';
import { AccessibilityInfo } from 'react-native';
import { createRoot } from 'test-renderer';

import { LaunchIntro } from '../LaunchIntro';
import { HANDOVER_MS, handoverAt } from '../launchPlan';

// Reanimated's native side has no implementation under Jest; the overlay's phases are plain React state.
jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual('react-native');
  const to = (v: number) => v;
  return {
    __esModule: true,
    default: { View },
    Easing: { bezier: () => (t: number) => t, linear: (t: number) => t },
    ReduceMotion: { Never: 'never' },
    useSharedValue: (v: number) => jest.requireActual('react').useRef({ value: v }).current,
    useAnimatedStyle: (f: () => object) => f(),
    withDelay: (_: number, v: number) => v,
    withSequence: (...v: number[]) => v[v.length - 1],
    withTiming: to,
  };
});
jest.mock('react-native-svg', () => ({ __esModule: true, default: 'Svg' }));
jest.mock('../../../ui/Mascot', () => ({
  MASCOT_PIVOT: { x: 0, y: 0 },
  MascotBody: () => null,
  MascotFaceArt: () => null,
  MascotLid: () => null,
  MascotShadow: () => null,
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));

describe('LaunchIntro onDone', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
  });
  afterEach(() => jest.useRealTimers());

  it('fires once, after the handover has faded out, and at once when the intro already played', async () => {
    const first = jest.fn();
    const done = jest.fn();
    const root = createRoot();
    await act(async () => {
      root.render(<LaunchIntro onFirstFrame={first} onDone={done} />);
    });
    expect(done).not.toHaveBeenCalled();
    // Reduce Motion is read asynchronously; the timers start once it answers.
    await act(async () => {});
    await act(async () => {
      jest.advanceTimersByTime(handoverAt('intro') + HANDOVER_MS - 1);
    });
    expect(done).not.toHaveBeenCalled();
    await act(async () => {
      jest.advanceTimersByTime(1000);
    });
    expect(done).toHaveBeenCalledTimes(1);

    // `played` lives as long as the runtime: a second intro in it is skipped: done straight away.
    const again = jest.fn();
    const root2 = createRoot();
    await act(async () => {
      root2.render(<LaunchIntro onFirstFrame={first} onDone={again} />);
    });
    expect(again).toHaveBeenCalledTimes(1);
  });
});
