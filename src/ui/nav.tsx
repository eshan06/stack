/**
 * The one way the app changes screens. Every action waits for the running screen transitions to
 * end (src/core/transitions.ts) and then runs in the order it was asked, so the native stack never
 * changes while a fade is running: no screen is added, removed or redrawn in the middle of one.
 *
 * A stack change mid-fade redraws every screen of the stack, and each screen's transition
 * progress (react-native-screens) is a native-driven animated value whose listeners are dropped
 * and added again on every redraw. If the fade reports progress in that gap, iOS logs
 * "Sending `onAnimatedValueUpdate` with no listeners registered", and in a development build the
 * warning's banner takes the next tap. The root stack itself never redraws for anything but the
 * gate (src/ui/RootStack.tsx).
 *
 * Raw `router`, `Redirect`, `useRouter` and `Link` from expo-router are off limits everywhere
 * else (eslint.config.js).
 */
import { router, useFocusEffect, type Href } from 'expo-router';
import { useCallback, useRef } from 'react';

import { whenIdle } from '../core/transitions';

export type { Href };

export const nav = {
  push: (href: Href) => whenIdle(() => router.push(href)),
  navigate: (href: Href) => whenIdle(() => router.navigate(href)),
  replace: (href: Href) => whenIdle(() => router.replace(href)),
  dismissTo: (href: Href) => whenIdle(() => router.dismissTo(href)),
  /** Back one screen; with `or`, goes there instead when there is no screen to go back to. */
  back: (or?: Href) =>
    whenIdle(() => {
      if (or !== undefined && !router.canGoBack()) router.replace(or);
      else router.back();
    }),
};

/**
 * Leaves a screen that has nothing to show for the given one, once the screen is in focus and its
 * own fade has ended. expo-router's Redirect replaces at once, in the middle of that fade.
 */
export function Redirect({ href }: { href: Href }) {
  const done = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (done.current) return;
      done.current = true;
      void nav.replace(href);
    }, [href]),
  );
  return null;
}
