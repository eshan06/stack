import appConfig, { isReleaseBuild, testStoreBlock } from '../../../app.config';

// Public behavior: what a TestFlight build needs from the app config. Oracle: RevenueCat's docs
// ("Test Store API keys in release builds": any build compiled without DEBUG, TestFlight
// included, crashes on purpose with a Test Store key) and App Store Connect, which takes one
// upload per build number. Rejects: a release build that carries the Test Store key, a debug
// build refused for it, and a build number the environment asked for that does not reach the app.

const config = { name: 'stack', slug: 'stack', plugins: [], ios: { bundleIdentifier: 'app.stackscan.stack' } };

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

describe('the release build check', () => {
  it('counts every non-Debug configuration as a release, the closed beta included', () => {
    expect(isReleaseBuild({})).toBe(false);
    expect(isReleaseBuild({ CONFIGURATION: 'Debug' })).toBe(false);
    expect(isReleaseBuild({ CONFIGURATION: 'DebugOptimized' })).toBe(false);
    expect(isReleaseBuild({ CONFIGURATION: 'Release' })).toBe(true);
    expect(isReleaseBuild({ CONFIGURATION: 'Release', STACK_BETA: '1' })).toBe(true);
  });
});

describe('the Test Store guard', () => {
  it("stops a release build, the closed beta too, with RevenueCat's Test Store key and says what to use", () => {
    const message = testStoreBlock({ CONFIGURATION: 'Release', STACK_BETA: '1', EXPO_PUBLIC_REVENUECAT_IOS_KEY: 'test_abc' });
    expect(message).toContain('Test Store key');
    expect(message).toContain('appl_');
    expect(message).not.toContain('test_abc');
    expect(testStoreBlock({ CONFIGURATION: 'Release', EXPO_PUBLIC_REVENUECAT_IOS_KEY: ' test_abc ' })).not.toBeNull();
  });

  it('lets debug builds use the Test Store key, and release builds the App Store key or none', () => {
    expect(testStoreBlock({ CONFIGURATION: 'Debug', EXPO_PUBLIC_REVENUECAT_IOS_KEY: 'test_abc' })).toBeNull();
    expect(testStoreBlock({ EXPO_PUBLIC_REVENUECAT_IOS_KEY: 'test_abc' })).toBeNull();
    expect(testStoreBlock({ CONFIGURATION: 'Release', STACK_BETA: '1', EXPO_PUBLIC_REVENUECAT_IOS_KEY: 'appl_abc' })).toBeNull();
    expect(testStoreBlock({ CONFIGURATION: 'Release', STACK_BETA: '1' })).toBeNull();
  });

  it('fails the app config itself for a closed beta build with the Test Store key', () => {
    const env = {
      CONFIGURATION: 'Release',
      STACK_BETA: '1',
      EXPO_PUBLIC_REVENUECAT_IOS_KEY: 'test_abc',
      EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID: '123-abc.apps.googleusercontent.com',
    };
    expect(() => withEnv(env, () => appConfig({ config } as never))).toThrow('Test Store key');
    const appStore = { ...env, EXPO_PUBLIC_REVENUECAT_IOS_KEY: 'appl_abc' };
    expect(() => withEnv(appStore, () => appConfig({ config } as never))).not.toThrow();
  });
});

describe('the build number', () => {
  it('comes from STACK_BUILD_NUMBER, keeping the rest of the iOS config', () => {
    const ios = withEnv({ STACK_BUILD_NUMBER: ' 202612091530 ' }, () => appConfig({ config } as never).ios);
    expect(ios).toEqual({ bundleIdentifier: 'app.stackscan.stack', usesAppleSignIn: true, buildNumber: '202612091530' });
  });

  it('stays as app.json has it without STACK_BUILD_NUMBER', () => {
    const ios = withEnv({ STACK_BUILD_NUMBER: undefined }, () => appConfig({ config } as never).ios);
    expect(ios).toEqual({ bundleIdentifier: 'app.stackscan.stack', usesAppleSignIn: true });
  });
});
