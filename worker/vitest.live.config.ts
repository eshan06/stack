/**
 * Opt-in, never run in CI or by `npm test`: the ten-label comparison against the live model.
 * `OPENAI_API_KEY=... npm run labels:live` (or the key in worker/.dev.vars). It spends the key
 * and calls NIH DSLD; nothing is printed but the scores.
 */
import { cloudflareTest } from '@cloudflare/vitest-plugin';
import { existsSync, readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

function apiKey(): string {
  if (process.env.OPENAI_API_KEY) return process.env.OPENAI_API_KEY;
  if (!existsSync('.dev.vars')) return '';
  return /^OPENAI_API_KEY=(.*)$/m.exec(readFileSync('.dev.vars', 'utf8'))?.[1].trim() ?? '';
}

export default defineConfig({
  plugins: [cloudflareTest({ wrangler: { configPath: './wrangler.jsonc' }, miniflare: { bindings: { OPENAI_API_KEY: apiKey() } } })],
  test: { include: ['live/*.live.ts'], testTimeout: 120_000 },
});
