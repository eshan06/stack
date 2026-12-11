import appConfig, { isPublicRelease } from '../../../app.config';
import { closedBetaFrom } from '../../data/closedBeta';
import { PLACEHOLDER_NAMES, PLACEHOLDERS } from '../placeholders';

// Public behavior: the project owner ships the plan's "Typical today" and the result's target date in
// the first public release (an accepted App Review risk), so no build refuses them; the paywall's
// "Skip for now (beta)" can still never ship in a build without STACK_BETA=1. Oracle:
// expo-constants loads app.config.ts in every iOS build with Xcode's CONFIGURATION set, and
// scripts/testflight.sh --release sets STACK_PUBLIC_RELEASE=1 from prebuild on. Rejects: a public
// release refused for the placeholders, or one that carries the closed beta's skip.

const config = { name: 'stack', slug: 'stack', plugins: [] };
const GOOGLE = '123-abc.apps.googleusercontent.com';

function withEnv<T>(env: Record<string, string | undefined>, run: () => T): T {
  const saved = { ...process.env };
  try {
    for (const [name, value] of Object.entries(env)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
    return run();
  } finally {
    process.env = saved;
  }
}

describe('the placeholder module', () => {
  it('holds only the plan\'s typical score per kind and a positive target, and no drawn curves', () => {
    expect(PLACEHOLDER_NAMES).toEqual(['resultTargetWeeks', 'planBeforeClean']);
    expect(PLACEHOLDERS.resultTargetWeeks).toBeGreaterThan(0);
    for (const v of Object.values(PLACEHOLDERS.planBeforeClean)) expect(v).toBeGreaterThan(0);
  });
});

describe('the release-build check', () => {
  it('counts only a non-Debug configuration that is not the closed beta as a public release', () => {
    expect(isPublicRelease({})).toBe(false);
    expect(isPublicRelease({ CONFIGURATION: 'Debug' })).toBe(false);
    expect(isPublicRelease({ CONFIGURATION: 'DebugOptimized' })).toBe(false);
    expect(isPublicRelease({ CONFIGURATION: 'Release' })).toBe(true);
    expect(isPublicRelease({ CONFIGURATION: 'Release', STACK_BETA: '1' })).toBe(false);
    expect(isPublicRelease({ CONFIGURATION: 'Release', STACK_BETA: '0' })).toBe(true);
  });

  it('builds a public release with the placeholders in, and with no paywall skip', () => {
    expect(PLACEHOLDER_NAMES.length).toBeGreaterThan(0);
    for (const env of [
      { CONFIGURATION: 'Release', STACK_BETA: undefined, STACK_PUBLIC_RELEASE: undefined },
      { CONFIGURATION: undefined, STACK_BETA: undefined, STACK_PUBLIC_RELEASE: '1' },
      { CONFIGURATION: 'Release', STACK_BETA: undefined, STACK_PUBLIC_RELEASE: '1' },
    ]) {
      const built = withEnv({ ...env, EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID: GOOGLE }, () => appConfig({ config } as never));
      expect(closedBetaFrom(built.extra)).toBe(false);
    }
  });

  it('gives the skip to the closed beta only', () => {
    const beta = withEnv({ CONFIGURATION: 'Release', STACK_BETA: '1', EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID: GOOGLE }, () => appConfig({ config } as never));
    expect(closedBetaFrom(beta.extra)).toBe(true);
    const debug = withEnv({ CONFIGURATION: 'Debug', STACK_BETA: undefined }, () => appConfig({ config } as never));
    expect(closedBetaFrom(debug.extra)).toBe(false);
  });

  it('carries no paywall skip in a public release build', () => {
    // Run with the build's environment (no STACK_BETA=1), the config it embeds must not be the closed beta.
    if (!isPublicRelease(process.env)) return;
    expect(closedBetaFrom(appConfig({ config } as never).extra)).toBe(false);
  });
});
