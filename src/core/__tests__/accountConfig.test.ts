import appConfig, { accountConfig, googleUrlScheme, signInBlock } from '../../../app.config';
import { googleScheme } from '../account';

// Public behavior: a build can sign in with Apple and Google. Oracle: Apple's capability is the
// com.apple.developer.applesignin entitlement, which Expo writes from ios.usesAppleSignIn; Google
// returns to an iOS client's id reversed, which the app must register as a URL scheme. Rejects: a
// Release build shipping a Google button with no client, and a Personal Team build failing to sign.

const CLIENT = '123-abc.apps.googleusercontent.com';
const config = { name: 'stack', slug: 'stack', scheme: 'stack', ios: { bundleIdentifier: 'app.stackscan.stack' }, plugins: [] };

describe("Google's return address", () => {
  it("is the client id reversed, as Google's iOS clients use, the same in the build and the app", () => {
    expect(googleScheme(CLIENT)).toBe('com.googleusercontent.apps.123-abc');
    expect(googleUrlScheme(CLIENT)).toBe(googleScheme(CLIENT));
  });

  it("is registered after the app's own scheme, only when there is a client", () => {
    expect(accountConfig(config, { EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID: CLIENT }).scheme).toEqual(['stack', 'com.googleusercontent.apps.123-abc']);
    expect(accountConfig(config, {}).scheme).toBe('stack');
  });
});

describe("Apple's capability", () => {
  it('is on, and left out only for a Personal Team build', () => {
    expect(accountConfig(config, {}).ios).toEqual({ bundleIdentifier: 'app.stackscan.stack', usesAppleSignIn: true });
    expect(accountConfig(config, { STACK_PERSONAL_TEAM: '1' }).ios?.usesAppleSignIn).toBe(false);
  });
});

describe('the sign-in release check', () => {
  it('stops a Release build, beta or public, without the Google client, and nothing else', () => {
    expect(signInBlock({ CONFIGURATION: 'Release' })).toContain('EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID');
    expect(signInBlock({ CONFIGURATION: 'Release', STACK_BETA: '1' })).toContain('README, "Accounts"');
    expect(signInBlock({ CONFIGURATION: 'Release', EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID: CLIENT })).toBeNull();
    expect(signInBlock({ CONFIGURATION: 'Debug' })).toBeNull();
    expect(signInBlock({})).toBeNull();
  });

  it('is applied by the app config itself', () => {
    const saved = { ...process.env };
    try {
      process.env.CONFIGURATION = 'Release';
      process.env.STACK_BETA = '1';
      delete process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;
      expect(() => appConfig({ config } as never)).toThrow('Sign in with Google could not work');
      process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID = CLIENT;
      const built = appConfig({ config } as never);
      expect(built.scheme).toEqual(['stack', 'com.googleusercontent.apps.123-abc']);
      expect(built.ios?.usesAppleSignIn).toBe(true);
    } finally {
      process.env = saved;
    }
  });
});
