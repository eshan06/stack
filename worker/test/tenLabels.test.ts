/**
 * Ten label photos read end to end, without a live model. For each of ten popular pre-workouts:
 * the text Apple Vision read on the iOS simulator from two photos of its DSLD label (ocr/), and
 * the answer OpenAI's Responses API gave for that text (raw/, recorded 2026-12-07 with the
 * Worker's own reader instructions). The text goes through POST /v1/label-text with a replay
 * in place of the network, so the real request building, response parsing and draft validation
 * run. The result is scored against NIH DSLD's own data for the same label, and the safety
 * card is computed from what was read. The pinned numbers are what the replay produced; a
 * regression in the reader, the parsing or the checks changes them and fails the test.
 * `npm run labels:live` runs the same comparison against the live model.
 */
import { env } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import type { LabelTextResponse } from '../../src/core/api';
import type { DsldLabel } from '../../src/core/dsld';
import { draftToLabel, type LabelDraft } from '../../src/core/labelDraft';
import { computeSafety, isFullCard } from '../../src/core/safety';
import { parseDsldSupplement } from '../../src/core/supplement';
import type { Deps, Env } from '../src/env';
import { handle } from '../src/index';
import { RULES } from '../src/rules';
import { score } from './labelMatch';

const dsldFiles = import.meta.glob('../../src/core/__fixtures__/supplements/dsld-*.json', { eager: true, import: 'default' }) as Record<string, DsldLabel>;
const ocrFiles = import.meta.glob('./fixtures/ten-labels/ocr/*.json', { eager: true, import: 'default' }) as Record<string, { panel: string; ingredients: string }>;
const rawFiles = import.meta.glob('./fixtures/ten-labels/raw/*.json', { eager: true, import: 'default' }) as Record<string, { model: string; response: unknown }>;

const byId = <T,>(files: Record<string, T>, id: string): T => {
  const hit = Object.entries(files).find(([path]) => path.endsWith(`/${id}.json`) || path.endsWith(`/dsld-${id}.json`));
  if (!hit) throw new Error(`no fixture for ${id}`);
  return hit[1];
};

/** Counts of DSLD rows (parts of blends included) whose amount the photos gave right, and of DSLD's other ingredients found in what was read. */
type Expected = { name: string; code: string; rows: number; right: number; ingredients: number; ingredientsRead: number };
const LABELS: Record<string, Expected> = {
  '335107': { name: 'Cellucor C4 Original Watermelon', code: '0842595133387', rows: 18, right: 13, ingredients: 10, ingredientsRead: 9 },
  '334784': { name: 'GHOST Legend Blue Raspberry', code: '0810128527743', rows: 26, right: 21, ingredients: 8, ingredientsRead: 8 },
  '229010': { name: 'DAS Labs Bucked Up Blue Raz', code: '0851005007019', rows: 14, right: 10, ingredients: 7, ingredientsRead: 7 },
  '232851': { name: 'Gorilla Mind Gorilla Mode Mango Peach', code: '0869269000370', rows: 12, right: 12, ingredients: 6, ingredientsRead: 6 },
  '298797': { name: 'Kaged Pre-Kaged Grape', code: '0855894008935', rows: 55, right: 16, ingredients: 10, ingredientsRead: 10 },
  '277643': { name: 'Alani Nu Pre-Workout Mimosa', code: '0810030511021', rows: 5, right: 5, ingredients: 7, ingredientsRead: 6 },
  '299229': { name: 'RYSE Pre-Workout Baja Burst', code: '0854050008352', rows: 17, right: 17, ingredients: 7, ingredientsRead: 3 },
  '269517': { name: 'Redcon1 Total War Blue Raspberry', code: '0850004759264', rows: 11, right: 10, ingredients: 8, ingredientsRead: 8 },
  '248748': { name: 'Legion Pulse Fruit Punch', code: '0793573238245', rows: 11, right: 11, ingredients: 10, ingredientsRead: 9 },
  '42244': { name: 'ON Gold Standard Pre-Workout Blueberry Lemonade', code: '0748927052978', rows: 22, right: 19, ingredients: 14, ingredientsRead: 10 },
};

async function readThroughTheRoute(id: string) {
  const recorded = byId(rawFiles, id);
  const replay: Deps['fetch'] = async () => new Response(JSON.stringify(recorded.response), { headers: { 'content-type': 'application/json' } });
  const base = env as unknown as Env;
  const deps: Deps = { env: { ...base, LABEL_LIMITER: undefined, OPENAI_API_KEY: 'replay', OPENAI_MODEL: recorded.model }, fetch: replay, now: () => Date.UTC(2026, 11, 7) };
  const res = await handle(
    new Request('https://api.test/v1/label-text', { method: 'POST', body: JSON.stringify(byId(ocrFiles, id)), headers: { 'content-type': 'application/json' } }),
    deps,
  );
  return { status: res.status, body: (await res.json()) as LabelTextResponse };
}

describe('ten label photos, replayed', () => {
  for (const [id, want] of Object.entries(LABELS)) {
    it(`${want.name}: read, scored against DSLD, and given a full safety card`, async () => {
      const { status, body } = await readThroughTheRoute(id);
      expect([status, body.status]).toEqual([200, 'read']);
      const draft = (body as { draft: LabelDraft }).draft;
      const truth = parseDsldSupplement(want.code, byId(dsldFiles, id));
      const got = score(draft, truth);
      expect(got).toMatchObject({ rows: want.rows, right: want.right, servingOk: true, ingredients: want.ingredients, ingredientsRead: want.ingredientsRead });
      expect(isFullCard(computeSafety(draftToLabel(want.code, draft, '2026-12-07'), RULES.safety))).toBe(true);
    });
  }
});

describe('the scoring itself', () => {
  const truth = { rows: [{ name: 'Caffeine Anhydrous', amount: 200, unit: 'mg' }, { name: 'Citrulline', amount: 6, unit: 'g' }], servingG: 10, otherIngredients: 'Other ingredients: citric acid, sucralose.' };
  it('counts an amount right after unit conversion and wrong when the number differs', () => {
    const read = { rows: [{ name: 'Caffeine (as anhydrous)', amount: 0.2, unit: 'g' }, { name: 'L-Citrulline', amount: 600, unit: 'mg' }], servingG: 10, otherIngredients: 'Ingredients: citric acid' };
    expect(score(read, truth)).toMatchObject({ rows: 2, found: 2, right: 1, servingOk: true, ingredients: 2, ingredientsRead: 1 });
  });
});
