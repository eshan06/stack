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
 *   temporary "Skip for now (beta)" (src/data/closedBeta.ts) is never in a public release;
 * - the public release, STACK_PUBLIC_RELEASE=1 (`scripts/testflight.sh --release`): the App Store
 *   build, on its own version line (PUBLIC_VERSION, 1.0.0 and up) so it is plain in App Store
 *   Connect's build picker, while the closed beta keeps app.json's 0.x version. It counts as a
 *   public release from prebuild on, so the placeholder guard stops it at once, and it can never
 *   be the closed beta too;
 * - the Test Store guard: any iOS build in a Release configuration, TestFlight included, stops
 *   here when EXPO_PUBLIC_REVENUECAT_IOS_KEY is RevenueCat's Test Store key, which crashes a
 *   release build on purpose;
 * - the build number, `ios.buildNumber`, from STACK_BUILD_NUMBER, which scripts/testflight.sh
 *   sets to a new number for every upload;
 * - accounts (README, "Accounts"): the Sign in with Apple capability, which a free Personal Team
 *   cannot have, so STACK_PERSONAL_TEAM=1 leaves it out of a build for your own iPhone; and
 *   Google's return address, a URL scheme made from EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID. A Release
 *   build stops here without that client, since its Sign in with Google could not work.
 */
import type { ConfigContext, ExpoConfig } from 'expo/config';

import placeholders from './src/core/placeholders.json';

/** The build's environment, as the build tools see it. */
export type BuildEnv = Readonly<Record<string, string | undefined>>;

/** The build says it is the closed beta (TestFlight). */
export function isClosedBeta(env: BuildEnv): boolean {
  return env.STACK_BETA === '1';
}

/** The version of a public release, for the App Store; the closed beta stays on app.json's 0.x. */
export const PUBLIC_VERSION = '1.0.0';

/** The build says it is the public release for the App Store (`scripts/testflight.sh --release`). */
export function isPublicBuild(env: BuildEnv): boolean {
  return env.STACK_PUBLIC_RELEASE === '1';
}

/**
 * An iOS build in a Release configuration, public or the closed beta. Xcode, `expo run:ios
 * --configuration Release` and EAS Build all set CONFIGURATION, and expo-constants loads this file
 * in every iOS build; a configuration counts as a release the way expo-constants decides it, when
 * its name does not contain "Debug".
 */
export function isReleaseBuild(env: BuildEnv): boolean {
  const configuration = env.CONFIGURATION;
  return !!configuration && !configuration.includes('Debug');
}

/**
 * A public release: a build that says it is one (STACK_PUBLIC_RELEASE=1), from prebuild on, or any
 * release build that does not say it is the closed beta (STACK_BETA=1).
 */
export function isPublicRelease(env: BuildEnv): boolean {
  return isPublicBuild(env) || (isReleaseBuild(env) && !isClosedBeta(env));
}

/** Why this build must stop, or null: one that says it is both the public release and the closed beta. */
export function releaseKindBlock(env: BuildEnv): string | null {
  if (!isPublicBuild(env) || !isClosedBeta(env)) return null;
  return (
    'stack: this build says it is both the public release (STACK_PUBLIC_RELEASE=1) and the closed beta (STACK_BETA=1). ' +
    'Build one or the other: scripts/testflight.sh --release for the App Store, scripts/testflight.sh for TestFlight.'
  );
}

/** The app's version: PUBLIC_VERSION for the public release, app.json's for every other build. */
export function appVersion(configVersion: string | undefined, env: BuildEnv): string | undefined {
  return isPublicBuild(env) ? PUBLIC_VERSION : configVersion;
}

/** Why this build must stop, or null when it may go on: a public release with placeholders still in. */
export function placeholderBlock(env: BuildEnv, names: readonly string[] = Object.keys(placeholders)): string | null {
  if (names.length === 0 || !isPublicRelease(env)) return null;
  const kind = isPublicBuild(env) ? 'STACK_PUBLIC_RELEASE=1' : `CONFIGURATION=${env.CONFIGURATION}`;
  return (
    `stack: this is a public release build (${kind}), and src/core/placeholders.json still holds ` +
    `made-up numbers and claims: ${names.join(', ')}. Replace them with real ones before a public release, ` +
    'or build the closed beta with STACK_BETA=1 (README, "Placeholder numbers").'
  );
}

/**
 * Why this build must stop, or null when it may go on: a release build with RevenueCat's Test
 * Store key (prefix `test_`). RevenueCat's SDK shows an alert and then crashes on purpose in any
 * build compiled without DEBUG, TestFlight included; release builds take the App Store key (`appl_`).
 */
export function testStoreBlock(env: BuildEnv): string | null {
  if (!isReleaseBuild(env) || !env.EXPO_PUBLIC_REVENUECAT_IOS_KEY?.trim().startsWith('test_')) return null;
  return (
    `stack: this is a release build (CONFIGURATION=${env.CONFIGURATION}), and EXPO_PUBLIC_REVENUECAT_IOS_KEY is ` +
    "RevenueCat's Test Store key, which crashes release builds and TestFlight on purpose. " +
    "Build with the App Store key (it starts with appl_) instead (README, \"TestFlight\")."
  );
}

/** Why this build must stop, or null: a Release build (beta or public) without Google's iOS client. */
export function signInBlock(env: BuildEnv): string | null {
  if (!isReleaseBuild(env) || env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID) return null;
  return (
    `stack: this is a Release build (CONFIGURATION=${env.CONFIGURATION}) without EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID, ` +
    "so its Sign in with Google could not work. Set it to the Google iOS OAuth client's id (README, \"Accounts\")."
  );
}

/**
 * Google's return address for an iOS client: its id reversed. The same as googleScheme in
 * src/core/account.ts, which the app signs in with; Expo loads this file on its own, so it cannot
 * import it (src/core/__tests__/accountConfig.test.ts keeps the two the same).
 */
export function googleUrlScheme(clientId: string): string {
  return clientId.split('.').reverse().join('.');
}

/** The accounts' part of the config: Apple's capability and Google's URL scheme. */
export function accountConfig(config: ExpoConfig, env: BuildEnv): Pick<ExpoConfig, 'scheme' | 'ios'> {
  const google = env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
  const base = config.scheme === undefined ? [] : Array.isArray(config.scheme) ? config.scheme : [config.scheme];
  return {
    // The app's own scheme stays first: links and expo-router use it.
    scheme: google ? [...base, googleUrlScheme(google)] : config.scheme,
    ios: { ...config.ios, usesAppleSignIn: env.STACK_PERSONAL_TEAM !== '1' },
  };
}

export default ({ config }: ConfigContext): ExpoConfig => {
  const blocked = releaseKindBlock(process.env) ?? placeholderBlock(process.env) ?? testStoreBlock(process.env) ?? signInBlock(process.env);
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
  const accounts = accountConfig(config as ExpoConfig, process.env);
  const buildNumber = process.env.STACK_BUILD_NUMBER?.trim();
  return {
    ...(config as ExpoConfig),
    version: appVersion(config.version, process.env),
    ...accounts,
    ios: buildNumber ? { ...accounts.ios, buildNumber } : accounts.ios,
    plugins,
    // The closed beta flag is always set here, from the environment alone, so nothing else can
    // turn the beta's skip on: a public release is by definition not the closed beta, and gets false.
    extra: { ...config.extra, closedBeta: isClosedBeta(process.env) },
  };
};
