/**
 * Apple's and Google's own sign-in sheets, which give an identity token for the API to check
 * (worker/src/identity.ts). No scope beyond the account id is asked for: no name, no email.
 *
 * Each sign-in makes a random nonce. The provider is given its SHA-256 and puts that in the
 * token; the API is sent the nonce itself, hashes it and compares, so a token is good for this
 * one sign-in only.
 *
 * Development builds sign in through the local test mode instead (testProvider.ts), unless built
 * with EXPO_PUBLIC_SIGN_IN=live; release builds never contain it.
 */
import * as AppleAuthentication from 'expo-apple-authentication';
import * as AuthSession from 'expo-auth-session';
import * as Crypto from 'expo-crypto';

import { googleScheme, type Provider } from '../../core/account';

export type Credential = { provider: Provider; identityToken: string; nonce: string; authorizationCode?: string };

/** `cancelled` is the person closing the provider's sheet: nothing to say. */
export type CredentialOutcome = { kind: 'credential'; credential: Credential } | { kind: 'cancelled' } | { kind: 'failed' };

export function base64url(bytes: Uint8Array): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  let out = '';
  let i = 0;
  for (; i + 2 < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
    out += alphabet[(n >> 18) & 63] + alphabet[(n >> 12) & 63] + alphabet[(n >> 6) & 63] + alphabet[n & 63];
  }
  if (i < bytes.length) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8);
    out += alphabet[(n >> 18) & 63] + alphabet[(n >> 12) & 63];
    if (i + 1 < bytes.length) out += alphabet[(n >> 6) & 63];
  }
  return out;
}

/** A fresh nonce, and the SHA-256 (lowercase hex) the provider is given. */
export async function makeNonce(): Promise<{ nonce: string; hash: string }> {
  const nonce = base64url(Crypto.getRandomBytes(32));
  const hash = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, nonce);
  return { nonce, hash: hash.toLowerCase() };
}

async function apple(): Promise<CredentialOutcome> {
  const { nonce, hash } = await makeNonce();
  try {
    const result = await AppleAuthentication.signInAsync({ requestedScopes: [], nonce: hash });
    if (!result.identityToken || !result.authorizationCode) return { kind: 'failed' };
    return { kind: 'credential', credential: { provider: 'apple', identityToken: result.identityToken, nonce, authorizationCode: result.authorizationCode } };
  } catch (e) {
    if ((e as { code?: string }).code === 'ERR_REQUEST_CANCELED') return { kind: 'cancelled' };
    console.warn('apple sign-in failed', e);
    return { kind: 'failed' };
  }
}

const GOOGLE: AuthSession.DiscoveryDocument = {
  authorizationEndpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
  tokenEndpoint: 'https://oauth2.googleapis.com/token',
};

/** The Google iOS OAuth client this build signs in with (README, "Accounts"). */
export const GOOGLE_IOS_CLIENT_ID = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ?? '';

/** Google's redirect for an iOS client: its id reversed, as a URL scheme the app registers (app.config.ts). */
export function googleRedirect(clientId: string): string {
  return `${googleScheme(clientId)}:/oauthredirect`;
}

/**
 * Google's sign-in in the system's web sheet: an authorization code with PKCE for this app's iOS
 * client, exchanged by the phone for the identity token. An iOS client has no secret.
 */
async function google(): Promise<CredentialOutcome> {
  if (!GOOGLE_IOS_CLIENT_ID) return { kind: 'failed' };
  const { nonce, hash } = await makeNonce();
  const redirectUri = googleRedirect(GOOGLE_IOS_CLIENT_ID);
  try {
    const request = new AuthSession.AuthRequest({
      clientId: GOOGLE_IOS_CLIENT_ID,
      redirectUri,
      scopes: ['openid'],
      responseType: AuthSession.ResponseType.Code,
      usePKCE: true,
      extraParams: { nonce: hash, prompt: 'select_account' },
    });
    const result = await request.promptAsync(GOOGLE);
    // Closing the sheet, or saying no on Google's consent page, is not a failure.
    if (result.type === 'error') return result.params.error === 'access_denied' ? { kind: 'cancelled' } : { kind: 'failed' };
    if (result.type !== 'success') return { kind: 'cancelled' };
    const code = result.params.code;
    if (!code) return { kind: 'failed' };
    const tokens = await AuthSession.exchangeCodeAsync(
      { clientId: GOOGLE_IOS_CLIENT_ID, code, redirectUri, extraParams: { code_verifier: request.codeVerifier ?? '' } },
      GOOGLE,
    );
    if (!tokens.idToken) return { kind: 'failed' };
    return { kind: 'credential', credential: { provider: 'google', identityToken: tokens.idToken, nonce } };
  } catch (e) {
    console.warn('google sign-in failed', e);
    return { kind: 'failed' };
  }
}

/** True in a development build signing in through the local test mode. */
export const TEST_MODE = __DEV__ && process.env.EXPO_PUBLIC_SIGN_IN !== 'live';

/** Opens the provider's sign-in sheet. */
export function credentialFrom(provider: Provider): Promise<CredentialOutcome> {
  if (__DEV__ && process.env.EXPO_PUBLIC_SIGN_IN !== 'live') {
    // Required here, not imported, so a release build leaves the test mode out entirely.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { testCredential } = require('./testProvider') as typeof import('./testProvider');
    return testCredential(provider);
  }
  return provider === 'apple' ? apple() : google();
}
