/**
 * app.json, plus what depends on the build's environment:
 * - local purchase testing on the simulator (plugins/withLocalStoreKit.js);
 * - no push entitlement, since the only notification is scheduled on the phone
 *   (plugins/withoutPushEntitlement.js);
 * - Sentry's build step, which uploads symbols for readable crash reports, only when the build
 *   has Sentry's organization, project and auth token (SENTRY_ORG, SENTRY_PROJECT,
 *   SENTRY_AUTH_TOKEN). Without them the app still builds, and crash reporting stays off unless
 *   EXPO_PUBLIC_SENTRY_DSN is set (src/data/telemetry.ts);
 * - the placeholder guard: a public release build stops here while src/core/placeholders.json
 *   still holds made-up numbers and claims, so they can never ship publicly by accident;
 * - the closed beta flag, `extra.closedBeta`, true only with STACK_BETA=1, so the paywall's
 *   temporary "Skip for now (beta)" (src/data/closedBeta.ts) is never in a public release.
 */
import type { ConfigContext, ExpoConfig } from 'expo/config';

import placeholders from './src/core/placeholders.json';

/** The build's environment, as the build tools see it. */
export type BuildEnv = Readonly<Record<string, string | undefined>>;

/** The build says it is the closed beta (TestFlight). */
export function isClosedBeta(env: BuildEnv): boolean {
  return env.STACK_BETA === '1';
}

/**
 * A public release: an iOS build in a Release configuration that does not say it is the closed
 * beta (STACK_BETA=1). Xcode, `expo run:ios --configuration Release` and EAS Build all set
 * CONFIGURATION, and expo-constants loads this file in every iOS build; a configuration counts as
 * a release the way expo-constants decides it, when its name does not contain "Debug".
 */
export function isPublicRelease(env: BuildEnv): boolean {
  const configuration = env.CONFIGURATION;
  return !!configuration && !configuration.includes('Debug') && !isClosedBeta(env);
}

/** Why this build must stop, or null when it may go on: a public release with placeholders still in. */
export function placeholderBlock(env: BuildEnv, names: readonly string[] = Object.keys(placeholders)): string | null {
  if (names.length === 0 || !isPublicRelease(env)) return null;
  return (
    `stack: this is a public release build (CONFIGURATION=${env.CONFIGURATION}), and src/core/placeholders.json still holds ` +
    `made-up numbers and claims: ${names.join(', ')}. Replace them with real ones before a public release, ` +
    'or build the closed beta with STACK_BETA=1 (README, "Placeholder numbers").'
  );
}

export default ({ config }: ConfigContext): ExpoConfig => {
  const blocked = placeholderBlock(process.env);
  if (blocked) throw new Error(blocked);
  const plugins = [
    ...(config.plugins ?? []),
    // Mods run last plugin first: the push entitlement comes out before the simulator copy is made.
    './plugins/withLocalStoreKit.js',
    './plugins/withoutPushEntitlement.js',
  ];
  const organization = process.env.SENTRY_ORG;
  const project = process.env.SENTRY_PROJECT;
  if (organization && project && process.env.SENTRY_AUTH_TOKEN) {
    plugins.push(['@sentry/react-native', { organization, project }]);
  }
  // Always set here, from the environment alone, so nothing else can turn the beta's skip on: a
  // public release is by definition not the closed beta, and gets false.
  return { ...(config as ExpoConfig), plugins, extra: { ...config.extra, closedBeta: isClosedBeta(process.env) } };
};
