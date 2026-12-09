/**
 * Development builds only: signing in through the API's local test mode (ACCOUNT_TEST_MODE=1,
 * worker/src/testIdentity.ts) in place of Apple's and Google's sheets, so the simulator, Maestro
 * and hand checks can sign in without the real credentials. The API hands out a token shaped
 * like the provider's own, for a named test person, and checks it the same way as a real one.
 *
 * Who signs in is a name of lowercase letters, digits and dashes: the launch argument
 * `-stackTestPerson <name>` when there is one (the Maestro flows, which set it as they launch,
 * so no link's navigation races their taps), else the last link stack://dev/account/<name>
 * opened, else "tester". Release builds never load this file (providers.ts requires it only
 * under __DEV__) and ignore both.
 */
import { Platform, Settings } from 'react-native';

import type { Provider } from '../../core/account';
import { API_URL } from '../api';
import { readJson, writeJson } from '../storage';
import { makeNonce, type CredentialOutcome } from './providers';

export const DEFAULT_TEST_PERSON = 'tester';

/** The launch argument that names the test person on iOS (Maestro's `launchApp` arguments). */
export const TEST_PERSON_ARGUMENT = 'stackTestPerson';

/** Where the test person is kept: here, not in storage.ts's keys, so release builds have no trace of it. */
const PERSON_KEY = 'stack.dev-account.v1';

const NAME = /^[a-z0-9-]{1,64}$/;

/** "stack://dev/account/<name>" to the name, or null for any other link. */
export function testPersonFromPath(path: string): string | null {
  const m = /^(?:[a-z][a-z0-9+.-]*:\/\/)?\/?(?:--\/)?dev\/account\/([^/?#]+)\/?(?:[?#].*)?$/i.exec(path.trim());
  const name = m?.[1].toLowerCase() ?? null;
  return name && NAME.test(name) ? name : null;
}

export async function setTestPerson(name: string): Promise<void> {
  await writeJson(PERSON_KEY, name);
}

/** The launch argument's name if it is a valid one, else the link's, else "tester". */
export function pickTestPerson(fromLaunch: unknown, fromLink: unknown): string {
  for (const name of [fromLaunch, fromLink]) {
    if (typeof name === 'string' && NAME.test(name)) return name;
  }
  return DEFAULT_TEST_PERSON;
}

export async function testPerson(): Promise<string> {
  const fromLaunch = Platform.OS === 'ios' ? Settings.get(TEST_PERSON_ARGUMENT) : undefined;
  return pickTestPerson(fromLaunch, await readJson<unknown>(PERSON_KEY));
}

export async function testCredential(provider: Provider): Promise<CredentialOutcome> {
  const { nonce, hash } = await makeNonce();
  try {
    const res = await fetch(`${API_URL}/v1/account/test-identity`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({ provider, subject: await testPerson(), nonceHash: hash }),
    });
    const body = (await res.json()) as { identityToken?: unknown; authorizationCode?: unknown };
    if (!res.ok || typeof body.identityToken !== 'string') {
      console.warn('test sign-in: the API is not in the test mode (ACCOUNT_TEST_MODE=1 in worker/.dev.vars)');
      return { kind: 'failed' };
    }
    const code = typeof body.authorizationCode === 'string' ? body.authorizationCode : undefined;
    return { kind: 'credential', credential: { provider, identityToken: body.identityToken, nonce, authorizationCode: code } };
  } catch {
    return { kind: 'failed' };
  }
}
