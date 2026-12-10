/** The Worker's bindings, as wrangler.jsonc and the secrets declare them. */
export interface Env {
  DB: D1Database;
  /** Cloudflare's rate limiter for "Report a problem"; absent where rate limiting is not set up. */
  REPORT_LIMITER?: RateLimit;
  /** Per-connection limit on product lookups, which spend the shared USDA key; absent where rate limiting is not set up. */
  LOOKUP_LIMITER?: RateLimit;
  /** Open Food Facts product reads allowed per minute, shared by every user. */
  OFF_READS_PER_MINUTE: string;
  /** How the API names itself to Open Food Facts. */
  OFF_USER_AGENT: string;
  /** data.gov key for USDA FoodData Central. A secret: never in code or config. */
  USDA_API_KEY: string;
  /** Per-connection limit on label reads, which spend the AI key; absent where rate limiting is not set up. */
  LABEL_LIMITER?: RateLimit;
  /** Label reads allowed a day, shared by every user: the cap on what the OpenAI key can spend. */
  LABEL_READS_PER_DAY: string;
  /** Checked labels taken a day, shared by every user: the cap on how fast they can fill the database. */
  LABEL_CONTRIBUTIONS_PER_DAY: string;
  /** OpenAI key for sorting label text into fields. A secret; without it label reads answer "reader-unavailable". */
  OPENAI_API_KEY?: string;
  /** "fixture" answers label reads with a recorded label, for local development and Maestro. Never set in production. */
  LABEL_READER?: string;
  /** Key for the one-way hash of the account that sent a label. A secret; without it POST /v1/labels answers 503. */
  SUBMITTER_SECRET?: string;
  /** The OpenAI model that sorts label text. */
  OPENAI_MODEL: string;

  // Accounts (src/accounts.ts). Without the Apple settings and ACCOUNT_SECRET, Sign in with Apple
  // answers "not-configured"; without GOOGLE_IOS_CLIENT_ID, so does Google.
  /** Per-connection limit on sign-ins; absent where rate limiting is not set up. */
  SIGN_IN_LIMITER?: RateLimit;
  /** Per-account limit on the signed-in routes; absent where rate limiting is not set up. */
  ACCOUNT_LIMITER?: RateLimit;
  /** The app's bundle id: the audience of its Apple identity tokens and its Sign in with Apple client id. */
  APPLE_BUNDLE_ID?: string;
  /** The Apple developer team that owns the Sign in with Apple key. A secret. */
  APPLE_TEAM_ID?: string;
  /** The Sign in with Apple key's id. A secret. */
  APPLE_KEY_ID?: string;
  /** The Sign in with Apple key (.p8, PEM). A secret: it exchanges and revokes Apple sign-ins. */
  APPLE_SIGN_IN_KEY?: string;
  /** The app's Google iOS OAuth client id: the audience of its Google identity tokens. Comma-separated for several. */
  GOOGLE_IOS_CLIENT_ID?: string;
  /** Seals the stored Apple refresh tokens (secretBox.ts). A secret: a long random string, never changed once set. */
  ACCOUNT_SECRET?: string;
  /** "1" turns on the local test mode (testIdentity.ts), for `wrangler dev` and Maestro only. Never set in production. */
  ACCOUNT_TEST_MODE?: string;
}

/** Outbound HTTP, passed in so tests can answer from recorded fixtures. */
export type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

import type { KeyFinder } from './identity';
import type { LabelReader } from './labelReader';

/**
 * `reader` replaces the live label reader, and `identityKeys` the providers' published keys,
 * for tests.
 */
export type Deps = { env: Env; fetch: Fetch; now: () => number; reader?: LabelReader; identityKeys?: KeyFinder };
