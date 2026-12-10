import appConfig from '../../../app.config';
import { closedBetaFrom } from '../closedBeta';

// Public behavior: the paywall's "Skip for now (beta)" shows only in a build that says it is the
// closed beta with STACK_BETA=1. Oracle: app.config.ts is what expo-constants embeds in the app,
// and the app reads its `extra.closedBeta`. Rejects: the skip in a build without STACK_BETA=1.

const config = { name: 'stack', slug: 'stack', plugins: [] };
// A Release build needs Google's iOS client to build at all (app.config.ts, signInBlock).
const GOOGLE_CLIENT = '123-abc.apps.googleusercontent.com';

function extraFor(env: Record<string, string>) {
  const saved = { ...process.env };
  try {
    delete process.env.STACK_BETA;
    delete process.env.CONFIGURATION;
    delete process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
    Object.assign(process.env, env);
    return appConfig({ config } as never).extra;
  } finally {
    process.env = saved;
  }
}

describe('the closed beta flag', () => {
  it('is on only with STACK_BETA=1', () => {
    expect(closedBetaFrom(extraFor({ STACK_BETA: '1' }))).toBe(true);
    expect(closedBetaFrom(extraFor({ CONFIGURATION: 'Release', STACK_BETA: '1', EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID: GOOGLE_CLIENT }))).toBe(true);
    expect(closedBetaFrom(extraFor({}))).toBe(false);
    expect(closedBetaFrom(extraFor({ CONFIGURATION: 'Debug' }))).toBe(false);
    expect(closedBetaFrom(extraFor({ STACK_BETA: '0' }))).toBe(false);
    expect(closedBetaFrom(extraFor({ STACK_BETA: 'true' }))).toBe(false);
  });

  it('cannot be turned on from app.json', () => {
    const saved = { ...process.env };
    try {
      delete process.env.STACK_BETA;
      expect(closedBetaFrom(appConfig({ config: { ...config, extra: { closedBeta: true } } } as never).extra)).toBe(false);
    } finally {
      process.env = saved;
    }
  });

  it('reads only closedBeta: true as the beta', () => {
    expect(closedBetaFrom({ closedBeta: true })).toBe(true);
    for (const extra of [undefined, null, {}, { closedBeta: 'true' }, { closedBeta: 1 }, { closedBeta: false }]) {
      expect(closedBetaFrom(extra)).toBe(false);
    }
  });
});
