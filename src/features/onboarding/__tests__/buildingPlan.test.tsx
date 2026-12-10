import { act } from 'react';
import { createRoot, type TestInstance } from 'test-renderer';

import YourPlan from '../../../app/onboarding/plan';

// Public behavior: "Building your stack" shows first, fills for about 3 seconds, holds, and then
// the plan takes its place on the same route by itself. Oracle: the approved onboarding boards 11
// and 12. The end-to-end flow cannot always see Building, because a Maestro tap on a large phone
// can take longer than Building shows; this test is where its order and timing are checked.
// Rejects: a plan that shows before the bar has filled, and a Building that never moves on.

// Reanimated's native side has no implementation under Jest; the phases are plain React state.
jest.mock('react-native-reanimated', () => {
  const { View } = jest.requireActual('react-native');
  return {
    __esModule: true,
    default: { View, createAnimatedComponent: (c: unknown) => c },
    Easing: { linear: (t: number) => t },
    FadeIn: { duration: () => ({ delay: () => undefined }) },
    useReducedMotion: () => false,
    useSharedValue: (v: number) => jest.requireActual('react').useRef({ value: v, set: () => {} }).current,
    useAnimatedStyle: (f: () => object) => f(),
    useAnimatedProps: (f: () => object) => f(),
    useAnimatedReaction: () => {},
    cancelAnimation: () => {},
    // The native side reports the finish; here it does so after the timing's own duration.
    withTiming: (v: number, cfg: { duration: number }, done?: (finished: boolean) => void) => {
      if (done) setTimeout(() => done(true), cfg.duration);
      return v;
    },
  };
});
jest.mock('react-native-worklets', () => ({ scheduleOnRN: (f: (...a: unknown[]) => void, ...a: unknown[]) => f(...a) }));
jest.mock('react-native-svg', () => ({ __esModule: true, default: 'Svg', Circle: 'Circle', Path: 'Path' }));
jest.mock('expo-router', () => ({ useFocusEffect: () => {}, useNavigation: () => ({ addListener: () => () => {} }) }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 20, bottom: 0, left: 0, right: 0 }) }));
jest.mock('expo-linear-gradient', () => ({ LinearGradient: 'LinearGradient' }));
jest.mock('../../../ui/Mascot', () => ({ Mascot: () => null }));
jest.mock('../../../data/telemetry', () => ({ track: jest.fn() }));
jest.mock('../useEstimate', () => ({ useEstimate: () => null, useWarmEstimate: () => () => {} }));
jest.mock('../../../data/AppState', () => ({ useAppState: () => ({ catalog: { products: new Array(100).fill(null) } }) }));
jest.mock('../../../data/Access', () => ({
  useAccess: () => ({ workouts: 'mid', goals: ['lean'], blockers: ['labels'], kinds: ['bar'] }),
}));

const shown = (c: TestInstance, id: string) => c.queryAll((n: TestInstance) => n.props.testID === id && typeof n.type === 'string').length > 0;

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

async function pass(ms: number) {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
}

it('shows Building, then the plan once the bar has filled and held', async () => {
  const root = createRoot();
  await act(async () => {
    root.render(<YourPlan />);
  });
  const c = root.container;
  expect(shown(c, 'onboarding-building')).toBe(true);
  expect(shown(c, 'onboarding-plan')).toBe(false);

  // The bar starts once Building has faded in (here by the fallback, 0.6 s) and fills for 3 s:
  // still filling at 3.5 seconds.
  await pass(3500);
  expect(shown(c, 'onboarding-building')).toBe(true);
  expect(shown(c, 'onboarding-plan')).toBe(false);

  // Full at 3.6 seconds, held long enough to see every row ticked, then the plan by itself.
  await pass(200);
  expect(shown(c, 'onboarding-plan')).toBe(false);
  await pass(1000);
  expect(shown(c, 'onboarding-building')).toBe(false);
  expect(shown(c, 'onboarding-plan')).toBe(true);
});
