/**
 * SQL text for whole candidate rows, for the build script's file. D1 refuses a statement over
 * 100 KB, so rows are grouped into INSERTs well under that.
 */
import type { CandidateRow } from '../../src/core/candidates';

export const CANDIDATE_COLUMNS = [
  'code',
  'category',
  'protein_form',
  'label_date',
  'doc',
  'clean',
  'gains',
  'safety_passed',
  'banned_stimulant',
  'scored_with',
] as const satisfies readonly (keyof CandidateRow)[];

const MAX_STATEMENT = 90_000;

function literal(value: string | number | null): string {
  if (value === null) return 'NULL';
  if (typeof value === 'number') return String(value);
  return `'${value.replace(/'/g, "''")}'`;
}

/** INSERT statements for these rows, each under D1's statement limit. */
export function candidateInserts(rows: CandidateRow[]): string[] {
  const head = `INSERT INTO candidates (${CANDIDATE_COLUMNS.join(', ')}) VALUES\n`;
  const out: string[] = [];
  let values: string[] = [];
  let size = head.length;
  for (const row of rows) {
    const tuple = `(${CANDIDATE_COLUMNS.map((c) => literal(row[c])).join(', ')})`;
    if (tuple.length + head.length + 2 > MAX_STATEMENT) throw new Error(`candidate ${row.code} is too large for one statement`);
    if (values.length > 0 && size + tuple.length + 2 > MAX_STATEMENT) {
      out.push(`${head}${values.join(',\n')};`);
      values = [];
      size = head.length;
    }
    values.push(tuple);
    size += tuple.length + 2;
  }
  if (values.length > 0) out.push(`${head}${values.join(',\n')};`);
  return out;
}
