/**
 * Accounts (Amendment 6): an optional Sign in with Apple or Google that backs up a person's stack,
 * scan history, avoid list and settings and brings them back on a new phone. What the app and the
 * API say to each other about it, shared by both. No email, password or name ever travels: the
 * API keeps the provider's account id, a backup and, for Apple, a token to revoke the sign-in.
 *
 * Pure TypeScript with no React Native imports, so the server can share it.
 */

export const PROVIDERS = ['apple', 'google'] as const;
export type Provider = (typeof PROVIDERS)[number];

export function isProvider(value: unknown): value is Provider {
  return typeof value === 'string' && (PROVIDERS as readonly string[]).includes(value);
}

/** How the app names each provider: "Signed in with Apple". */
export const PROVIDER_NAMES: Record<Provider, string> = { apple: 'Apple', google: 'Google' };

/** The account as the API describes it: its own random id, never the provider's. */
export type AccountInfo = { id: string; provider: Provider; createdAt: number };

/** The account's backup, without its contents. */
export type BackupInfo = { revision: number; updatedAt: number; bytes: number };

/**
 * POST /v1/account/sign-in. `nonce` is the random value the app made; the provider was given
 * its SHA-256 (hex), which the identity token carries back. `create: false` (Welcome's "Already
 * have an account?") signs in only to an account that already exists, so checking for a backup
 * never makes one.
 */
export type SignInBody = {
  provider: Provider;
  identityToken: string;
  nonce: string;
  /** Apple only: exchanged once for the token that revokes the sign-in when the account is deleted. */
  authorizationCode?: string;
  create?: boolean;
};

export type SignInAnswer = { session: string; account: AccountInfo; backup: BackupInfo | null };

/** PUT /v1/account/backup: the whole backup, replacing the one at `baseRevision`. */
export type BackupBody = { baseRevision: number; backup: { format: number } & Record<string, unknown> };

/**
 * The largest backup the API keeps, as JSON. A heavy user's backup, two years at 6 scans a day
 * with 950 different products, is about 3.3 MB, so this leaves twice that and more
 * (worker/test/accounts.test.ts builds it from real labels).
 */
export const MAX_BACKUP_BYTES = 7_000_000;

/** What the API answers when something about the account is wrong, by `status`. */
export type AccountError =
  | 'bad-sign-in'
  | 'bad-token'
  | 'nonce-used'
  | 'no-account'
  | 'signed-out'
  | 'not-configured'
  | 'provider-unavailable'
  | 'busy'
  | 'bad-backup'
  | 'backup-too-large'
  | 'conflict'
  | 'no-backup';

/**
 * The URL scheme Google's sign-in returns to for an iOS OAuth client: the client id reversed,
 * "123-abc.apps.googleusercontent.com" becoming "com.googleusercontent.apps.123-abc". The app
 * registers it (app.config.ts) and the sign-in redirects to it (src/data/account/providers.ts).
 */
export function googleScheme(clientId: string): string {
  return clientId.split('.').reverse().join('.');
}
