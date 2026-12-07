/**
 * USDA FoodData Central Branded Foods from its bulk download, as rows of the usda_branded table
 * (migrations/0004_usda_branded.sql). worker/scripts/build-usda.ts writes them to a SQL file.
 *
 * A row keeps a record in the shape the search API gives, with only the fields src/core/usda.ts
 * reads, so a barcode reads the same from the download as from the API.
 */
import { normalizeBarcode } from '../../src/core/barcode';
import type { FdcFood } from '../../src/core/usda';
import { insertStatements, literal } from './sqlText';

export type UsdaBulkRow = { gtin: string; fdcId: number; food: FdcFood };

/** The canonical barcode a scan gives for this record, or null when it has none. */
export function bulkCode(food: FdcFood): string | null {
  return normalizeBarcode(food.gtinUpc ?? '')?.code ?? null;
}

/** True when `a` is a newer record than `b`: published later, or the same day with a higher id. */
export function newerRecord(a: Pick<FdcFood, 'publishedDate' | 'fdcId'>, b: Pick<FdcFood, 'publishedDate' | 'fdcId'>): boolean {
  const byDate = (a.publishedDate ?? '').localeCompare(b.publishedDate ?? '');
  return byDate !== 0 ? byDate > 0 : a.fdcId > b.fdcId;
}

/** The fields src/core/usda.ts reads, without empty ones. */
export function bulkFood(food: FdcFood): FdcFood {
  const out: FdcFood = { fdcId: food.fdcId };
  const keep = [
    'description',
    'gtinUpc',
    'brandOwner',
    'brandName',
    'ingredients',
    'foodCategory',
    'servingSize',
    'servingSizeUnit',
    'householdServingFullText',
    'publishedDate',
  ] as const;
  for (const key of keep) {
    const value = food[key];
    if (value !== undefined && value !== null && value !== '') Object.assign(out, { [key]: value });
  }
  const nutrients = (food.foodNutrients ?? [])
    .filter((n) => typeof n.nutrientId === 'number' && typeof n.value === 'number')
    .map((n) => ({ nutrientId: n.nutrientId, value: n.value }));
  if (nutrients.length > 0) out.foodNutrients = nutrients;
  return out;
}

/**
 * Loading a release: every row is written with that release (new barcodes added, changed ones
 * replaced), then rows from older releases, barcodes the download no longer has, are removed.
 * Lookups keep being answered throughout.
 */
export function* usdaBulkStatements(rows: Iterable<UsdaBulkRow>, release: string): Generator<string> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(release)) throw new Error(`release must be YYYY-MM-DD, not ${release}`);
  yield* insertStatements(
    'INSERT INTO usda_branded (gtin, fdc_id, food_json, release) VALUES\n',
    (function* () {
      for (const r of rows) yield { id: `barcode ${r.gtin}`, values: [r.gtin, r.fdcId, JSON.stringify(bulkFood(r.food)), release] };
    })(),
    '\nON CONFLICT (gtin) DO UPDATE SET fdc_id = excluded.fdc_id, food_json = excluded.food_json, release = excluded.release',
  );
  yield `DELETE FROM usda_branded WHERE release <> ${literal(release)};`;
}
