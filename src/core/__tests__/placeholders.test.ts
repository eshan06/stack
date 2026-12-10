import appConfig, { isPublicRelease, placeholderBlock } from '../../../app.config';
import { closedBetaFrom } from '../../data/closedBeta';
import { PLACEHOLDER_NAMES, PLACEHOLDERS } from '../placeholders';

// Public behavior: the made-up numbers onboarding shows during the closed beta, and the paywall's
// "Skip for now (beta)", can never ship in a public release. Oracle: expo-constants loads
// app.config.ts in every iOS build with Xcode's CONFIGURATION set, and a configuration without
// "Debug" in its name is a release. Rejects: a Release build for the App Store going through
// while src/core/placeholders.json has entries, or carrying the closed beta's skip.

const config = { name: 'stack', slug: 'stack', plugins: [] };

describe('the placeholder module', () => {
  it('holds what the proof screens draw: two five-point charts each and a positive target', () => {
    for (const chart of [PLACEHOLDERS.longTermWithStack, PLACEHOLDERS.longTermOnYourOwn, PLACEHOLDERS.liftsWithStack, PLACEHOLDERS.liftsOnYourOwn]) {
      expect(chart).toHaveLength(5);
      for (const v of chart) expect(Number.isFinite(v)).toBe(true);
    }
    expect(PLACEHOLDERS.resultTargetWeeks).toBeGreaterThan(0);
  });

  it('holds nothing in a public release build', () => {
    // Run with the build's environment (CONFIGURATION=Release, no STACK_BETA=1), this fails until
    // every placeholder is replaced with a real number. Everywhere else it has nothing to check.
    if (!isPublicRelease(process.env)) return;
    expect(PLACEHOLDER_NAMES).toEqual([]);
  });

  it('carries no paywall skip in a public release build', () => {
    // As above: with the build's environment, the config it embeds must not be the closed beta.
    if (!isPublicRelease(process.env)) return;
    expect(closedBetaFrom(appConfig({ config } as never).extra)).toBe(false);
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

  it('stops a public release while placeholders remain, naming them and how to go on', () => {
    const message = placeholderBlock({ CONFIGURATION: 'Release' });
    expect(message).toContain('src/core/placeholders.json');
    for (const name of PLACEHOLDER_NAMES) expect(message).toContain(name);
    expect(message).toContain('STACK_BETA=1');
    expect(placeholderBlock({ CONFIGURATION: 'Release' }, [])).toBeNull();
    expect(placeholderBlock({ CONFIGURATION: 'Debug' })).toBeNull();
    expect(placeholderBlock({ CONFIGURATION: 'Release', STACK_BETA: '1' })).toBeNull();
  });

  it('fails the app config itself for a public release, and only then', () => {
    const saved = { ...process.env };
    try {
      process.env.CONFIGURATION = 'Release';
      delete process.env.STACK_BETA;
      expect(() => appConfig({ config } as never)).toThrow('still holds made-up numbers');
      process.env.STACK_BETA = '1';
      process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID = '123-abc.apps.googleusercontent.com';
      expect(() => appConfig({ config } as never)).not.toThrow();
      delete process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
      process.env.CONFIGURATION = 'Debug';
      delete process.env.STACK_BETA;
      expect(appConfig({ config } as never).name).toBe('stack');
    } finally {
      process.env = saved;
    }
  });

  it('gives a public release without placeholders no paywall skip, and the closed beta one', () => {
    const saved = { ...process.env };
    try {
      jest.isolateModules(() => {
        // Once every placeholder is replaced, a public release builds: it must not be the beta.
        jest.doMock('../placeholders.json', () => ({}));
        // eslint-disable-next-line @typescript-eslint/no-require-imports -- a fresh copy, with the mock above
        const { default: emptied } = require('../../../app.config') as typeof import('../../../app.config');
        process.env.CONFIGURATION = 'Release';
        process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID = '123-abc.apps.googleusercontent.com';
        delete process.env.STACK_BETA;
        expect(closedBetaFrom(emptied({ config } as never).extra)).toBe(false);
        process.env.STACK_BETA = '1';
        expect(closedBetaFrom(emptied({ config } as never).extra)).toBe(true);
      });
    } finally {
      process.env = saved;
      jest.dontMock('../placeholders.json');
    }
  });
});
