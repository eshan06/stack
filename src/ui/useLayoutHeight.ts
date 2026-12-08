import { useCallback, useState } from 'react';
import type { LayoutChangeEvent } from 'react-native';

/**
 * A view's laid-out height, starting from `initial` until the first layout reports it. Screens
 * with a floating footer use it to keep their last rows clear of a pill that large text has
 * made taller than its 56 px.
 */
export function useLayoutHeight(initial: number): [number, (e: LayoutChangeEvent) => void] {
  const [height, setHeight] = useState(initial);
  const onLayout = useCallback((e: LayoutChangeEvent) => {
    const next = Math.round(e.nativeEvent.layout.height);
    setHeight((prev) => (prev === next ? prev : next));
  }, []);
  return [height, onLayout];
}
