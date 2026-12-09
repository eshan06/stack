/**
 * What every onboarding screen does as it shows: one analytics event each time it comes into
 * view, one more when it is left forward, and, once its fade has ended, one more kind of
 * product worked out for the estimate while the screen is read (useEstimate.ts).
 */
import { useFocusEffect } from 'expo-router';
import { useCallback } from 'react';

import { barFill, type OnboardingStep } from '../../core/onboarding';
import { track } from '../../data/telemetry';
import { useWarmEstimate } from './useEstimate';

/**
 * Records the screen as shown when it gains focus (again after Back), and returns the screen's
 * place on the step bar and `advance`, to call as the person moves forward from it. `ready`
 * holds the event back until the screen is really the one showing (Welcome, before the saved
 * answers load).
 */
export function useStep(step: OnboardingStep, ready = true): { progress: number; advance: () => void } {
  const warm = useWarmEstimate();
  useFocusEffect(
    useCallback(() => {
      if (!ready) return;
      track({ name: 'onboarding_step', props: { step, action: 'shown' } });
      warm();
      // `warm` is new each render and changes nothing that matters here.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [step, ready]),
  );
  const advance = useCallback(() => track({ name: 'onboarding_step', props: { step, action: 'advanced' } }), [step]);
  return { progress: barFill(step), advance };
}
