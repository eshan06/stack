/**
 * Builds the USDA FoodData Central Branded Foods rows (migrations/0004_usda_branded.sql) from
 * its bulk download and writes them as SQL, so food lookups need the USDA API only for barcodes
 * the download lacks.
 *
 *   npm run usda:build -- --usda <FoodData_Central_branded_food_csv_*.zip>
 *   npm run usda:load:local     (or usda:load:remote, a step the project owner takes)
 *
 * Download, public domain: USDA FoodData Central, "Branded Foods" CSV,
 * https://fdc.nal.usda.gov/download-datasets. Run this again whenever USDA publishes a new release
 * there (the same download the swap candidates read); loading it replaces the rows of the
 * release before, and lookups keep being answered while it loads.
 *
 * extract_usda.py (needs python3) reads the download; this keeps the newest record for each
 * barcode a scan gives and writes the rows.
 *
 * Options: --out <dir> (default .usda), --records <file> to reuse an extract from an earlier run.
 */
import { spawnSync } from 'node:child_process';
import { createReadStream, createWriteStream, mkdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

import { FDC_NUTRIENT_IDS, type FdcFood } from '../../src/core/usda';
import { bulkCode, newerRecord, usdaBulkStatements, type UsdaBulkRow } from '../src/usdaBulk';

const HERE = dirname(fileURLToPath(import.meta.url));
const WORKER = resolve(HERE, '..');

function arg(name: string): string | null {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? (process.argv[i + 1] ?? null) : null;
}

type Line = { meta?: { usda?: { release?: string | null } }; usda?: FdcFood };

async function* records(file: string): AsyncGenerator<Line> {
  const lines = createInterface({ input: createReadStream(file, 'utf8'), crlfDelay: Infinity });
  for await (const line of lines) if (line) yield JSON.parse(line) as Line;
}

async function main(): Promise<void> {
  const out = resolve(WORKER, arg('out') ?? '.usda');
  mkdirSync(out, { recursive: true });

  let file = arg('records');
  if (!file) {
    const usda = arg('usda');
    if (!usda) throw new Error('Give --usda <zip> (or --records <file> from an earlier run).');
    file = join(out, 'usda.jsonl');
    console.error('Reading the download (several minutes)...');
    const run = spawnSync('python3', ['-I', join(WORKER, 'scripts', 'extract_usda.py'), resolve(usda), file, out, FDC_NUTRIENT_IDS], { stdio: 'inherit' });
    if (run.status !== 0) throw new Error('extract_usda.py failed');
  }

  // Pass 1: which record each barcode keeps. Records that read as the same barcode (a GTIN-14
  // and its UPC, say) keep the newest, as the API's search does.
  let release: string | null = null;
  let read = 0;
  let noBarcode = 0;
  const keep = new Map<string, { fdcId: number; publishedDate?: string }>();
  for await (const r of records(file)) {
    if (r.meta) {
      release = r.meta.usda?.release ?? null;
      continue;
    }
    if (!r.usda) continue;
    read++;
    const code = bulkCode(r.usda);
    if (!code) {
      noBarcode++;
      continue;
    }
    const kept = keep.get(code);
    if (!kept || newerRecord(r.usda, kept)) keep.set(code, { fdcId: r.usda.fdcId, publishedDate: r.usda.publishedDate });
  }
  if (!release) throw new Error('The extract does not name its release.');

  // Pass 2: write those records.
  async function* rows(): AsyncGenerator<UsdaBulkRow> {
    for await (const r of records(file!)) {
      const code = r.usda ? bulkCode(r.usda) : null;
      if (r.usda && code && keep.get(code)?.fdcId === r.usda.fdcId) yield { gtin: code, fdcId: r.usda.fdcId, food: r.usda };
    }
  }
  const sqlFile = join(out, 'usda.sql');
  const sql = createWriteStream(sqlFile);
  const write = (text: string) => new Promise<void>((done) => (sql.write(text) ? done() : sql.once('drain', done)));
  await write(`-- Written by worker/scripts/build-usda.ts from USDA FoodData Central Branded Foods ${release}. Load with: npm run usda:load:local\n`);
  const kept: UsdaBulkRow[] = [];
  let statements = 0;
  const flush = async () => {
    for (const statement of usdaBulkStatements(kept, release!)) {
      // The release's DELETE comes once, after every row.
      if (statement.startsWith('DELETE')) continue;
      await write(`${statement}\n`);
      statements++;
    }
    kept.length = 0;
  };
  for await (const row of rows()) {
    kept.push(row);
    if (kept.length >= 5000) await flush();
  }
  await flush();
  const last = [...usdaBulkStatements([], release)].at(-1)!;
  await write(`${last}\n`);
  await new Promise<void>((done) => sql.end(done));

  console.log(
    JSON.stringify(
      { release, read, noBarcode, barcodes: keep.size, statements: statements + 1, file: sqlFile, bytes: statSync(sqlFile).size },
      null,
      2,
    ),
  );
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
