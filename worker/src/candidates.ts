/**
 * No-price swap candidates (src/core/candidates.ts), served from D1 per kind:
 *
 *   GET /v1/candidates/:category/:form?gains=N   bars, powders and shakes of one protein form
 *   GET /v1/candidates/preworkout?passed=N       pre-workouts
 *
 * The phone sends only what the scanned product's label says (its Gains, or how many safety
 * checks it passes), never its Clean score: that one uses the avoid list, which stays on the
 * phone. So the API returns the candidates that could beat any Clean score, best Clean first,
 * with a count of each Clean score for the "checked" numbers, and the phone scores the
 * candidates again with its avoid list.
 *
 * When the rules change, the scheduled job scores the stored rows again, a batch a minute.
 */
import { CANDIDATES_SERVED, candidateRow, scoredWith, type Candidate, type CandidatesResponse } from '../../src/core/candidates';

export type { CandidatesResponse };
import { PROTEIN_FORMS, type ProteinForm, type SwapCategory } from '../../src/core/catalog';
import type { Rules } from '../../src/core/rules';
import { CATALOG } from './catalog';

export type CandidateQuery =
  | { category: Exclude<SwapCategory, 'preworkout'>; form: ProteinForm; gains: number }
  | { category: 'preworkout'; form: null; passed: number };

const FOOD = /^\/v1\/candidates\/(bar|powder|shake)\/([a-z]+)$/;

function whole(value: string | null, max: number): number | null {
  if (value === null || !/^\d{1,3}$/.test(value)) return null;
  const n = Number(value);
  return n <= max ? n : null;
}

/** The request as a query, or null when the path or a number is wrong. */
export function parseCandidateQuery(path: string, params: URLSearchParams): CandidateQuery | null {
  if (path === '/v1/candidates/preworkout') {
    const passed = whole(params.get('passed'), 20);
    return passed === null ? null : { category: 'preworkout', form: null, passed };
  }
  const m = FOOD.exec(path);
  if (!m || !(PROTEIN_FORMS as readonly string[]).includes(m[2])) return null;
  const gains = whole(params.get('gains'), 100);
  return gains === null ? null : { category: m[1] as 'bar' | 'powder' | 'shake', form: m[2] as ProteinForm, gains };
}

export async function serveCandidates(db: D1Database, query: CandidateQuery, rules: Rules): Promise<CandidatesResponse> {
  const minClean = CATALOG.rules.minClean;
  const kind = 'category = ?1 AND protein_form IS ?2';
  const second = query.category === 'preworkout' ? 'safety_passed > ?3 AND banned_stimulant = 0' : 'gains >= ?3';
  const threshold = query.category === 'preworkout' ? query.passed : query.gains;
  const order = query.category === 'preworkout' ? 'clean DESC, safety_passed DESC' : 'clean DESC, gains DESC';
  const bind = (sql: string, ...more: number[]) => db.prepare(sql).bind(query.category, query.form, threshold, ...more);

  const [histogram, passing, served] = await db.batch([
    db.prepare(`SELECT clean, COUNT(*) AS n FROM candidates WHERE ${kind} AND clean IS NOT NULL GROUP BY clean`).bind(query.category, query.form),
    bind(`SELECT COUNT(*) AS n FROM candidates WHERE ${kind} AND clean IS NOT NULL AND ${second}`),
    bind(
      `SELECT doc FROM candidates WHERE ${kind} AND clean >= ?4 AND ${second} ORDER BY ${order}, label_date DESC, code LIMIT ?5`,
      minClean,
      CANDIDATES_SERVED,
    ),
  ]);

  const cleanCounts = new Array<number>(101).fill(0);
  let total = 0;
  for (const r of histogram.results as { clean: number; n: number }[]) {
    if (r.clean >= 0 && r.clean <= 100) cleanCounts[r.clean] += r.n;
    total += r.n;
  }
  return {
    rulesVersion: rules.version,
    category: query.category,
    form: query.form,
    total,
    cleanCounts,
    passSecond: (passing.results[0] as { n: number } | undefined)?.n ?? 0,
    candidates: (served.results as { doc: string }[]).map((r) => JSON.parse(r.doc) as Candidate),
  };
}

/** Rows scored per run of the scheduled job. */
export const RESCORE_BATCH = 400;

/**
 * Scores again up to `limit` stored candidates that were scored with other rules. Once none are
 * left it records the rules in candidate_state, so later runs read one row and stop. Returns how
 * many rows it scored. Does nothing before a build has been loaded.
 */
export async function rescoreCandidates(db: D1Database, rules: Rules, limit = RESCORE_BATCH): Promise<number> {
  const stamp = scoredWith(rules);
  const state = await db.prepare('SELECT scored_with FROM candidate_state WHERE id = 1').first<{ scored_with: string }>();
  if (!state || state.scored_with === stamp) return 0;
  const { results } = await db
    .prepare('SELECT doc FROM candidates WHERE scored_with < ?1 OR scored_with > ?1 LIMIT ?2')
    .bind(stamp, limit)
    .all<{ doc: string }>();
  const updates = results.map((r) => {
    const row = candidateRow(JSON.parse(r.doc) as Candidate, rules);
    return db
      .prepare(
        'UPDATE candidates SET protein_form = ?1, doc = ?2, clean = ?3, gains = ?4, safety_passed = ?5, banned_stimulant = ?6, scored_with = ?7 WHERE code = ?8',
      )
      .bind(row.protein_form, row.doc, row.clean, row.gains, row.safety_passed, row.banned_stimulant, row.scored_with, row.code);
  });
  if (results.length < limit) updates.push(db.prepare('UPDATE candidate_state SET scored_with = ?1 WHERE id = 1').bind(stamp));
  if (updates.length > 0) await db.batch(updates);
  return results.length;
}
