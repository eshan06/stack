/**
 * The small part of JSON Web Tokens the accounts need, on the Workers runtime's Web Crypto:
 * reading a token, checking an RS256 signature against a published key (Apple's and Google's
 * identity tokens), and signing ES256 (Apple's client secret) and RS256 (the local test mode).
 */

export type JwtHeader = { alg?: unknown; kid?: unknown; typ?: unknown };
export type JwtClaims = Record<string, unknown>;
/** Bytes in an ArrayBuffer of their own, which is what Web Crypto takes. */
export type Bytes = Uint8Array<ArrayBuffer>;

export type Jwt = { header: JwtHeader; claims: JwtClaims; signed: Bytes; signature: Bytes };

/** One public key as a JWKS lists it. */
export type PublicJwk = JsonWebKey & { kid?: string; alg?: string; use?: string };

const encoder = new TextEncoder();
const decoder = new TextDecoder();

/** UTF-8 bytes in an ArrayBuffer of their own (TextEncoder's type allows a shared buffer). */
function utf8(text: string): Bytes {
  return new Uint8Array(encoder.encode(text));
}

export function base64url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromBase64url(text: string): Bytes {
  if (!/^[A-Za-z0-9_-]*$/.test(text)) throw new Error('not base64url');
  const padded = text.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (text.length % 4)) % 4);
  const raw = atob(padded);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

function jsonPart(text: string): Record<string, unknown> {
  const value: unknown = JSON.parse(decoder.decode(fromBase64url(text)));
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('not a JSON object');
  return value as Record<string, unknown>;
}

/** The token's parts, or null for anything that is not a signed JWT. Checks nothing yet. */
export function parseJwt(token: string): Jwt | null {
  if (typeof token !== 'string' || token.length > 8192) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    return {
      header: jsonPart(parts[0]),
      claims: jsonPart(parts[1]),
      signed: utf8(`${parts[0]}.${parts[1]}`),
      signature: fromBase64url(parts[2]),
    };
  } catch {
    return null;
  }
}

/** True when `jwt` carries a valid RS256 signature by `key`. */
export async function verifyRs256(jwt: Jwt, key: PublicJwk): Promise<boolean> {
  if (jwt.header.alg !== 'RS256' || key.kty !== 'RSA') return false;
  try {
    const cryptoKey = await crypto.subtle.importKey(
      'jwk',
      { kty: 'RSA', n: key.n, e: key.e, alg: 'RS256', ext: true },
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify'],
    );
    return await crypto.subtle.verify('RSASSA-PKCS1-v1_5', cryptoKey, jwt.signature, jwt.signed);
  } catch {
    return false;
  }
}

async function signWith(header: Record<string, unknown>, claims: JwtClaims, sign: (data: Bytes) => Promise<ArrayBuffer>): Promise<string> {
  const head = base64url(encoder.encode(JSON.stringify(header)));
  const body = base64url(encoder.encode(JSON.stringify(claims)));
  const signature = await sign(utf8(`${head}.${body}`));
  return `${head}.${body}.${base64url(new Uint8Array(signature))}`;
}

/** An RS256 token, for the local test mode's stand-in identity tokens and for tests. */
export function signRs256(claims: JwtClaims, key: CryptoKey, kid: string): Promise<string> {
  return signWith({ alg: 'RS256', kid, typ: 'JWT' }, claims, (data) => crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, data));
}

/**
 * An ES256 token signed with a PKCS #8 P-256 private key in PEM, as Apple's .p8 key files are.
 * Web Crypto's ECDSA signature is already the 64-byte r and s that JWS asks for.
 */
export async function signEs256(claims: JwtClaims, pem: string, kid: string): Promise<string> {
  const der = fromPem(pem);
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  return signWith({ alg: 'ES256', kid }, claims, (data) => crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, data));
}

/** A PEM file's bytes; also takes the key with its line breaks written as \n, as secrets often are. */
export function fromPem(pem: string): Bytes {
  const body = pem
    .replace(/\\n/g, '\n')
    .replace(/-----(BEGIN|END) [A-Z ]+-----/g, '')
    .replace(/\s+/g, '');
  const raw = atob(body);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/** SHA-256 as lowercase hex: nonces, session tokens. */
export async function sha256Hex(text: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(text)));
  return [...digest].map((b) => b.toString(16).padStart(2, '0')).join('');
}
