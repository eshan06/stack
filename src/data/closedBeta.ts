/**
 * Whether this build is the closed beta (TestFlight): app.config.ts sets `extra.closedBeta` only
 * when the build's environment has STACK_BETA=1, and expo-constants carries it into the app. Every
 * other build, a public App Store release above all, reads false here.
 *
 * Temporary: the paywall's "Skip for now (beta)" uses it while the store cannot sell plans yet
 * (README, "Closed beta"). app.config.ts sets the flag only with STACK_BETA=1, and
 * src/core/__tests__/placeholders.test.ts checks a public release never has it.
 */
import Constants from 'expo-constants';

/** The build's flag, from the app config's `extra`; anything but `closedBeta: true` is not the beta. */
export function closedBetaFrom(extra: unknown): boolean {
  return !!extra && typeof extra === 'object' && (extra as { closedBeta?: unknown }).closedBeta === true;
}

export const CLOSED_BETA = closedBetaFrom(Constants.expoConfig?.extra);
