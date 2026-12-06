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
}

/** Outbound HTTP, passed in so tests can answer from recorded fixtures. */
export type Fetch = (input: string, init?: RequestInit) => Promise<Response>;

export type Deps = { env: Env; fetch: Fetch; now: () => number };
