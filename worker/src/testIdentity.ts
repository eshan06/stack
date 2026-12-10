/**
 * The local test mode (ACCOUNT_TEST_MODE=1, set only for `wrangler dev` and never in production):
 * a stand-in for Apple's and Google's sign-in sheets, so development builds, Maestro flows and
 * hand checks can sign in without the real credentials. It hands out identity tokens shaped like
 * the providers' own (same issuer, audience, expiry and nonce), signed with a key made when the
 * server starts, and in this mode sign-in trusts only that key. Every other check is the real one.
 */
import type { Provider } from '../../src/core/account';
import type { IdentityConfig, KeyFinder } from './identity';
import { signRs256, type PublicJwk } from './jwt';

const KID = 'stack-local-test';

let pair: Promise<{ privateKey: CryptoKey; publicJwk: PublicJwk }> | null = null;

function keyPair() {
  pair ??= (async () => {
    const generated = (await crypto.subtle.generateKey(
      { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
      true,
      ['sign', 'verify'],
    )) as CryptoKeyPair;
    const publicJwk = (await crypto.subtle.exportKey('jwk', generated.publicKey)) as PublicJwk;
    return { privateKey: generated.privateKey, publicJwk: { ...publicJwk, kid: KID, alg: 'RS256' } };
  })();
  return pair;
}

/** In the test mode, the only key sign-in trusts. */
export const testKeys: KeyFinder = async (_url, kid) => (kid === KID ? (await keyPair()).publicJwk : null);

/** A test person's name, as a Maestro flow or `stack://dev/account/<name>` gives it. */
export const TEST_SUBJECT = /^[a-z0-9-]{1,64}$/;

/** An identity token for `subject` from `provider`, carrying `nonceHash`, valid for ten minutes. */
export async function testIdentityToken(config: IdentityConfig, provider: Provider, subject: string, nonceHash: string, now: number): Promise<string> {
  const iat = Math.floor(now / 1000);
  const claims = {
    iss: config.issuers[0],
    aud: config.audiences[0],
    sub: `test-${provider}-${subject}`,
    iat,
    exp: iat + 600,
    nonce: nonceHash,
  };
  return signRs256(claims, (await keyPair()).privateKey, KID);
}
