/**
 * SQL text for whole rows, for the build scripts' files. D1 refuses a statement over 100 KB, so
 * rows are grouped into INSERTs well under that.
 */

export type SqlValue = string | number | null;

const MAX_STATEMENT = 90_000;

export function literal(value: SqlValue): string {
  if (value === null) return 'NULL';
  if (typeof value === 'number') return String(value);
  return `'${value.replace(/'/g, "''")}'`;
}

/**
 * INSERT statements for these rows, each under D1's statement limit: `head` is the statement up to
 * VALUES, `tail` anything after the rows (such as an ON CONFLICT clause). `id` names the row in
 * the error when it is too large for one statement.
 */
export function* insertStatements(
  head: string,
  rows: Iterable<{ id: string; values: SqlValue[] }>,
  tail = '',
): Generator<string> {
  const end = `${tail};`;
  const fixed = head.length + end.length;
  let tuples: string[] = [];
  let size = fixed;
  for (const row of rows) {
    const tuple = `(${row.values.map(literal).join(', ')})`;
    if (tuple.length + fixed + 2 > MAX_STATEMENT) throw new Error(`${row.id} is too large for one statement`);
    if (tuples.length > 0 && size + tuple.length + 2 > MAX_STATEMENT) {
      yield `${head}${tuples.join(',\n')}${end}`;
      tuples = [];
      size = fixed;
    }
    tuples.push(tuple);
    size += tuple.length + 2;
  }
  if (tuples.length > 0) yield `${head}${tuples.join(',\n')}${end}`;
}
