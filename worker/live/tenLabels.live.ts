import { env } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import type { LabelTextResponse } from '../../src/core/api';
import { dsldLabelUrl, type DsldLabel } from '../../src/core/dsld';
import type { LabelDraft } from '../../src/core/labelDraft';
import { parseDsldSupplement } from '../../src/core/supplement';
import type { Env } from '../src/env';
import { handle } from '../src/index';
import { score } from '../test/labelMatch';

const ocr = import.meta.glob('../test/fixtures/ten-labels/ocr/*.json', { eager: true, import: 'default' }) as Record<string, { panel: string; ingredients: string }>;
const live = env as unknown as Env;

describe.skipIf(!live.OPENAI_API_KEY)('ten labels, live model against DSLD', () => {
  for (const [path, text] of Object.entries(ocr)) {
    const id = /\/(\d+)\.json$/.exec(path)![1];
    it(`DSLD ${id}`, async () => {
      const res = await handle(new Request('https://api.test/v1/label-text', { method: 'POST', body: JSON.stringify(text) }), {
        env: { ...live, LABEL_LIMITER: undefined },
        fetch: (input, init) => fetch(input, init),
        now: Date.now,
      });
      const body = (await res.json()) as LabelTextResponse;
      expect(body.status).toBe('read');
      const truth = parseDsldSupplement(null, (await (await fetch(dsldLabelUrl(id))).json()) as DsldLabel);
      console.log(id, JSON.stringify(score((body as { draft: LabelDraft }).draft, truth)));
    });
  }
});
