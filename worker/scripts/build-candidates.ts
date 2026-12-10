/**
 * Builds the no-price swap candidates from the two label databases' bulk downloads and writes
 * them as SQL for the candidates table (migrations/0003_candidates.sql).
 *
 *   npm run candidates:build -- --usda <FoodData_Central_branded_food_csv_*.zip> --dsld <DSLD-full-database-JSON.zip>
 *   npm run candidates:load:local     (or candidates:load:remote, a step the project owner takes)
 *
 * Downloads, both public domain:
 *   USDA FoodData Central, "Branded Foods" CSV: https://fdc.nal.usda.gov/download-datasets
 *   NIH DSLD, "Download full database" JSON:    https://dsld.od.nih.gov/download
 *
 * Which labels are kept, and how they are scored, is src/core/candidates.ts: this script only
 * reads the downloads (through extract_labels.py, which needs python3), applies it, and writes
 * the rows. Run it when either database publishes a new release, or when the app starts reading
 * a label line the stored rows lack; any other rules change needs no new build, because the API
 * scores the stored rows again on its own.
 *
 * Options: --out <dir> (default .candidates), --today YYYY-MM-DD (default today),
 * --labels <file> to reuse an extract from an earlier run.
 */
import { spawnSync } from 'node:child_process';
import { createReadStream, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

import catalogJson from '../../catalog/catalog.json';
import rulesJson from '../../rules/rules.json';
import {
  candidateFromDsld,
  candidateFromFdc,
  candidateRow,
  dedupeCandidates,
  scoredWith,
  USDA_CATEGORIES,
  type Candidate,
  type CandidateRow,
  type CandidateSkip,
  type FdcBulkFood,
} from '../../src/core/candidates';
import { parseCatalog } from '../../src/core/catalog';
import type { DsldLabel } from '../../src/core/dsld';
import { parseRules } from '../../src/core/rules';
import { FDC_NUTRIENT_IDS } from '../../src/core/usda';
import { candidateInserts } from '../src/candidateSql';

const HERE = dirname(fileURLToPath(import.meta.url));
const WORKER = resolve(HERE, '..');

function arg(name: string): string | null {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? (process.argv[i + 1] ?? null) : null;
}

function localDate(value: string | null): Date {
  if (!value) return new Date();
  const [y, m, d] = value.split('-').map(Number);
  return new Date(y, m - 1, d);
}

async function main(): Promise<void> {
  const rulesParsed = parseRules(rulesJson);
  if (!rulesParsed.ok) throw new Error(`rules/rules.json is invalid: ${rulesParsed.errors.join('; ')}`);
  const catalogParsed = parseCatalog(catalogJson);
  if (!catalogParsed.ok) throw new Error(`catalog/catalog.json is invalid: ${catalogParsed.errors.join('; ')}`);
  const rules = rulesParsed.rules;
  const swapRules = catalogParsed.catalog.rules;
  const today = localDate(arg('today'));
  const out = resolve(WORKER, arg('out') ?? '.candidates');
  mkdirSync(out, { recursive: true });

  let labels = arg('labels');
  if (!labels) {
    const usda = arg('usda');
    const dsld = arg('dsld');
    if (!usda || !dsld) throw new Error('Give --usda <zip> and --dsld <zip> (or --labels <file> from an earlier run).');
    const categories = join(out, 'usda-categories.json');
    writeFileSync(categories, JSON.stringify([...new Set(Object.values(USDA_CATEGORIES).flat())]));
    labels = join(out, 'labels.jsonl');
    console.error('Reading the downloads (several minutes)...');
    const run = spawnSync('python3', ['-I', join(WORKER, 'scripts', 'extract_labels.py'), resolve(usda), resolve(dsld), categories, labels, FDC_NUTRIENT_IDS], {
      stdio: 'inherit',
    });
    if (run.status !== 0) throw new Error('extract_labels.py failed');
  }

  let meta: { usda?: { release?: string | null }; dsld?: { release?: string | null } } = {};
  const kept: Candidate[] = [];
  const skipped: Partial<Record<CandidateSkip, number>> = {};
  const lines = createInterface({ input: createReadStream(labels, 'utf8'), crlfDelay: Infinity });
  for await (const line of lines) {
    if (!line) continue;
    const record = JSON.parse(line) as { meta?: typeof meta; usda?: FdcBulkFood; dsld?: DsldLabel };
    if (record.meta) {
      meta = record.meta;
      continue;
    }
    const outcome = record.usda ? candidateFromFdc(record.usda, today) : candidateFromDsld(record.dsld!, swapRules, today);
    if (outcome.ok) kept.push(outcome.candidate);
    else skipped[outcome.skip] = (skipped[outcome.skip] ?? 0) + 1;
  }

  // A barcode in both databases keeps its USDA record (food) or DSLD label (pre-workout), whichever came first.
  const byCode = new Map<string, Candidate>();
  for (const c of kept) if (!byCode.has(c.code)) byCode.set(c.code, c);
  const candidates = dedupeCandidates([...byCode.values()]);
  const rows: CandidateRow[] = candidates.map((c) => candidateRow(c, rules));

  const builtOn = today.toISOString().slice(0, 10);
  const sql = [
    '-- Written by worker/scripts/build-candidates.ts. Load with: npm run candidates:load:local',
    'DELETE FROM candidates;',
    ...candidateInserts(rows),
    `INSERT INTO candidate_builds (built_on, usda_release, dsld_release, candidates, scored_with) VALUES (${[
      builtOn,
      meta.usda?.release ?? null,
      meta.dsld?.release ?? null,
    ]
      .map((v) => (v === null ? 'NULL' : `'${v}'`))
      .join(', ')}, ${rows.length}, '${scoredWith(rules)}');`,
    `INSERT OR REPLACE INTO candidate_state (id, scored_with) VALUES (1, '${scoredWith(rules)}');`,
  ].join('\n');
  writeFileSync(join(out, 'candidates.sql'), `${sql}\n`);

  const counts: Record<string, number> = {};
  for (const r of rows) {
    const key = `${r.category}${r.protein_form ? `/${r.protein_form}` : ''}`;
    counts[key] = (counts[key] ?? 0) + 1;
  }
  console.log(
    JSON.stringify(
      {
        builtOn,
        releases: { usda: meta.usda?.release ?? null, dsld: meta.dsld?.release ?? null },
        scoredWith: scoredWith(rules),
        read: kept.length + Object.values(skipped).reduce((a, b) => a + (b ?? 0), 0),
        kept: kept.length,
        afterDedupe: rows.length,
        byKind: Object.fromEntries(Object.entries(counts).sort()),
        skipped,
        file: join(out, 'candidates.sql'),
        bytes: readFileSync(join(out, 'candidates.sql')).length,
      },
      null,
      2,
    ),
  );
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
