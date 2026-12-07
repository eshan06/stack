/** SQL text for whole candidate rows, for the build script's file. */
import type { CandidateRow } from '../../src/core/candidates';
import { insertStatements } from './sqlText';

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

/** INSERT statements for these rows, each under D1's statement limit. */
export function candidateInserts(rows: CandidateRow[]): string[] {
  const head = `INSERT INTO candidates (${CANDIDATE_COLUMNS.join(', ')}) VALUES\n`;
  return [...insertStatements(head, rows.map((row) => ({ id: `candidate ${row.code}`, values: CANDIDATE_COLUMNS.map((c) => row[c]) })))];
}
