/**
 * Encrypts the few stored values that grant something, Apple's refresh tokens, with a key derived
 * from the ACCOUNT_SECRET secret (AES-256-GCM), so a copy of the database alone cannot use them.
 */
import { base64url, fromBase64url } from './jwt';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

async function keyFrom(secret: string): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey('raw', encoder.encode(secret), 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: encoder.encode('stack accounts'), info: encoder.encode('apple refresh token v1') },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

/** "v1." then the random 12-byte IV and the ciphertext, in base64url. */
export async function seal(secret: string, text: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyFrom(secret), encoder.encode(text)));
  const out = new Uint8Array(iv.length + sealed.length);
  out.set(iv);
  out.set(sealed, iv.length);
  return `v1.${base64url(out)}`;
}

/** The text `seal` was given, or null when it was sealed with another secret or changed since. */
export async function open(secret: string, value: string): Promise<string | null> {
  if (!value.startsWith('v1.')) return null;
  try {
    const bytes = fromBase64url(value.slice(3));
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, await keyFrom(secret), bytes.slice(12));
    return decoder.decode(plain);
  } catch {
    return null;
  }
}
