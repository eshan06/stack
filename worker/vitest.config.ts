import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin';
import { defineConfig } from 'vitest/config';

export default defineConfig(async () => {
  const migrations = await readD1Migrations('./migrations');
  return {
    plugins: [
      cloudflareTest({
        wrangler: { configPath: './wrangler.jsonc' },
        miniflare: {
          bindings: { TEST_MIGRATIONS: migrations, USDA_API_KEY: 'TEST_KEY' },
          // Tests answer every upstream call from recorded fixtures; anything that still
          // reaches the network fails loudly.
          outboundService: () => new Response('Network calls are not allowed in tests', { status: 599 }),
        },
      }),
    ],
    test: { setupFiles: ['./test/setup.ts'] },
  };
});
