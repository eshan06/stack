/**
 * The USDA bulk extractors (worker/scripts/extract_labels.py for the swap candidates,
 * extract_usda.py for food lookups) run on a small download built here, the way the build
 * scripts run them: with the nutrient ids from FDC_NUTRIENT_IDS. A record read from the bulk
 * download must score the same as one from the API, so an everyday-track bar keeps the total
 * sugars, fat, carbohydrate and fiber its per-100 g score needs.
 */
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { RULES } from '../__fixtures__/rules';
import { candidateFromFdc, candidateRow, type FdcBulkFood, type FoodCandidate } from '../candidates';
import { computeClean } from '../clean';
import { isUnscorable } from '../gains';
import { FDC_NUTRIENT, FDC_NUTRIENT_IDS, parseFdcFood } from '../usda';

const SCRIPTS = join(__dirname, '../../../worker/scripts');
const TODAY = new Date(2026, 11, 10);
const CODE = '0855569110505';
const RELEASE = 'FoodData_Central_branded_food_csv_2026-10-29';

/** A 71 g bar with 16 g protein in 350 kcal: under 5 g per 100 kcal, so the everyday track. */
const PER_100G: Record<keyof typeof FDC_NUTRIENT, number> = {
  protein: 22.54,
  kcal: 493,
  satFat: 8.45,
  sodium: 63,
  addedSugars: 16.9,
  sugarAlcohols: 0,
  sugars: 25.4,
  fiber: 5.6,
  fat: 31,
  carbs: 36.6,
};

/** The nutrient ids the extractors kept before rules 1.3, which lack the per-100 g lines. */
const BEFORE_1_3 = [1003, 1008, 1258, 1093, 1235, 1086].join(',');

let dir: string;

function csv(rows: Record<string, string | number>[]): string {
  const head = Object.keys(rows[0]);
  const cell = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  return [head.map(cell).join(','), ...rows.map((r) => head.map((h) => cell(r[h])).join(','))].join('\n') + '\n';
}

function python(args: string[]): void {
  const run = spawnSync('python3', ['-I', ...args], { encoding: 'utf8' });
  if (run.status !== 0) throw new Error(`python3 ${args[0]} failed: ${run.stderr}`);
}

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), 'bulk-extract-'));
  const files: Record<string, string> = {
    [`${RELEASE}/branded_food.csv`]: csv([
      {
        fdc_id: 2664740,
        brand_owner: 'Perfect Bar, LLC',
        brand_name: 'PERFECT BAR',
        gtin_upc: '855569110505',
        ingredients: 'PEANUT BUTTER, HONEY, NONFAT DRY MILK, COCONUT, DRIED WHOLE EGG POWDER, COCONUT OIL, RICE PROTEIN',
        serving_size: 71,
        serving_size_unit: 'g',
        household_serving_fulltext: '1 BAR',
        branded_food_category: 'Snack, Energy & Granola Bars',
        market_country: 'United States',
        available_date: '2023-11-16',
        modified_date: '2023-11-16',
        discontinued_date: '',
      },
    ]),
    [`${RELEASE}/food.csv`]: csv([
      { fdc_id: 2664740, data_type: 'branded_food', description: 'COCONUT PEANUT BUTTER PROTEIN BAR', publication_date: '2023-11-16' },
    ]),
    [`${RELEASE}/food_nutrient.csv`]: csv(
      (Object.keys(PER_100G) as (keyof typeof FDC_NUTRIENT)[]).map((k, i) => ({
        id: i + 1,
        fdc_id: 2664740,
        nutrient_id: FDC_NUTRIENT[k],
        amount: PER_100G[k],
      })),
    ),
  };
  for (const [name, body] of Object.entries(files)) writeFileSync(join(dir, name.replace('/', '__')), body);
  writeFileSync(join(dir, 'categories.json'), JSON.stringify(['Snack, Energy & Granola Bars']));
  writeFileSync(join(dir, 'files.json'), JSON.stringify(Object.keys(files)));
  python([
    '-c',
    [
      'import json, os, sys, zipfile',
      'd = sys.argv[1]',
      "with zipfile.ZipFile(os.path.join(d, 'usda.zip'), 'w') as z:",
      "    for name in json.load(open(os.path.join(d, 'files.json'))):",
      "        z.write(os.path.join(d, name.replace('/', '__')), name)",
      "zipfile.ZipFile(os.path.join(d, 'dsld.zip'), 'w').close()",
    ].join('\n'),
    dir,
  ]);
});

afterAll(() => rmSync(dir, { recursive: true, force: true }));

/** The USDA records an extractor wrote, as the build scripts read them. */
function records(file: string): FdcBulkFood[] {
  return readFileSync(file, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line) as { usda?: FdcBulkFood })
    .flatMap((line) => (line.usda ? [line.usda] : []));
}

function extractLabels(nutrients: string): FdcBulkFood {
  const out = join(dir, `labels-${nutrients.length}.jsonl`);
  python([join(SCRIPTS, 'extract_labels.py'), join(dir, 'usda.zip'), join(dir, 'dsld.zip'), join(dir, 'categories.json'), out, nutrients]);
  const [food] = records(out);
  return food;
}

function candidate(food: FdcBulkFood): FoodCandidate {
  const out = candidateFromFdc(food, TODAY);
  if (!out.ok) throw new Error(`not a candidate: ${out.skip}`);
  return out.candidate as FoodCandidate;
}

describe('extract_labels.py', () => {
  it('keeps every nutrient the app reads, so an everyday-track candidate gets a Clean score', () => {
    const food = extractLabels(FDC_NUTRIENT_IDS);
    expect(food.foodNutrients?.map((n) => n.nutrientId).sort()).toEqual(Object.values(FDC_NUTRIENT).sort());
    const c = candidate(food);
    expect(c.label.per100g).toMatchObject({ kcal: 493, sugarsG: 25.4, satFatG: 8.45, fatG: 31, carbsG: 36.6, fiberG: 5.6, sodiumMg: 63 });
    expect(candidateRow(c, RULES).clean).toEqual(expect.any(Number));
  });

  it('without total sugars, leaves the candidate unscored, never a swap, though the app scores the product without them', () => {
    const food = extractLabels(BEFORE_1_3);
    expect(candidateRow(candidate(food), RULES).clean).toBeNull();
    const parsed = parseFdcFood(CODE, food);
    if (parsed.kind !== 'product') throw new Error('incomplete');
    expect(computeClean(parsed.product, RULES.clean)).toMatchObject({ track: 'everyday', everyday: { missing: ['sugarsG'] } });
  });
});

describe('extract_usda.py', () => {
  it('keeps every nutrient the app reads, so a bulk lookup scores as the API one does', () => {
    const out = join(dir, 'usda.jsonl');
    python([join(SCRIPTS, 'extract_usda.py'), join(dir, 'usda.zip'), out, join(dir, 'work'), FDC_NUTRIENT_IDS]);
    const [food] = records(out);
    expect(food.foodNutrients?.map((n) => n.nutrientId).sort()).toEqual(Object.values(FDC_NUTRIENT).sort());
    const parsed = parseFdcFood(CODE, food);
    if (parsed.kind !== 'product') throw new Error('incomplete');
    expect(isUnscorable(computeClean(parsed.product, RULES.clean))).toBe(false);
  });
});
