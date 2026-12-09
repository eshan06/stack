import appConfig, { isPublicRelease, placeholderBlock } from '../../../app.config';
import values from '../placeholders.json';
import { PLACEHOLDER_NAMES, PLACEHOLDERS } from '../placeholders';

// Public behavior: the made-up numbers onboarding shows during the closed beta can never ship in
// a public release. Oracle: expo-constants loads app.config.ts in every iOS build with Xcode's
// CONFIGURATION set, and a configuration without "Debug" in its name is a release. Rejects: a
// Release build for the App Store going through while src/core/placeholders.json has entries.

const config = { name: 'stack', slug: 'stack', plugins: [] };

describe('the placeholder module', () => {
  it('holds every made-up number in one file, read back unchanged', () => {
    expect(PLACEHOLDERS).toEqual(values);
    expect(PLACEHOLDER_NAMES).toEqual(Object.keys(values));
  });

  it('holds nothing in a public release build', () => {
    // Run with the build's environment (CONFIGURATION=Release, no STACK_BETA=1), this fails until
    // every placeholder is replaced with a real number. Everywhere else it has nothing to check.
    if (!isPublicRelease(process.env)) return;
    expect(PLACEHOLDER_NAMES).toEqual([]);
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
      expect(() => appConfig({ config } as never)).not.toThrow();
      process.env.CONFIGURATION = 'Debug';
      delete process.env.STACK_BETA;
      expect(appConfig({ config } as never).name).toBe('stack');
    } finally {
      process.env = saved;
    }
  });
});
