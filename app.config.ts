/**
 * app.json, plus what depends on the build's environment:
 * - local purchase testing on the simulator (plugins/withLocalStoreKit.js);
 * - no push entitlement, since the only notification is scheduled on the phone
 *   (plugins/withoutPushEntitlement.js);
 * - Sentry's build step, which uploads symbols for readable crash reports, only when the build
 *   has Sentry's organization, project and auth token (SENTRY_ORG, SENTRY_PROJECT,
 *   SENTRY_AUTH_TOKEN). Without them the app still builds, and crash reporting stays off unless
 *   EXPO_PUBLIC_SENTRY_DSN is set (src/data/telemetry.ts).
 */
import type { ConfigContext, ExpoConfig } from 'expo/config';

export default ({ config }: ConfigContext): ExpoConfig => {
  const plugins = [
    ...(config.plugins ?? []),
    // Mods run last plugin first: the push entitlement comes out before the simulator copy is made.
    './plugins/withLocalStoreKit.js',
    './plugins/withoutPushEntitlement.js',
  ];
  const { SENTRY_ORG, SENTRY_PROJECT, SENTRY_AUTH_TOKEN } = process.env;
  if (SENTRY_ORG && SENTRY_PROJECT && SENTRY_AUTH_TOKEN) {
    plugins.push(['@sentry/react-native', { organization: SENTRY_ORG, project: SENTRY_PROJECT }]);
  }
  return { ...(config as ExpoConfig), plugins };
};
