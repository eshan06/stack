/**
 * Scores the fields read from label photos against DSLD's own data for the same label: the
 * matching rule of the ten-photo check. A DSLD row is paired with the read row whose name is
 * closest (spelling, or every DSLD word found in the printed name), best pairs first, and the
 * pair counts as right when the amounts agree after unit conversion.
 */
export type Row = { name: string; amount: number | null; unit: string | null; members?: Row[] };
export type Fields = { rows: Row[]; servingG: number | null; otherIngredients: string | null };

const MASS: Record<string, number> = { g: 1000, mg: 1, mcg: 0.001, µg: 0.001, ug: 0.001 };

/** Python's difflib.SequenceMatcher(None, a, b).ratio() for short strings. */
export function ratio(a: string, b: string): number {
  if (a.length + b.length === 0) return 1;
  const matched = (alo: number, ahi: number, blo: number, bhi: number): number => {
    let best = { i: alo, j: blo, k: 0 };
    for (let i = alo; i < ahi; i++) {
      for (let j = blo; j < bhi; j++) {
        let k = 0;
        while (i + k < ahi && j + k < bhi && a[i + k] === b[j + k]) k++;
        if (k > best.k) best = { i, j, k };
      }
    }
    if (best.k === 0) return 0;
    return best.k + matched(alo, best.i, blo, best.j) + matched(best.i + best.k, ahi, best.j + best.k, bhi);
  };
  return (2 * matched(0, a.length, 0, b.length)) / (a.length + b.length);
}

function norm(name: string): string {
  const n = name.toLowerCase().replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').replace(/[®™*†‡°^]/g, '');
  return n.replace(/[^a-z0-9]+/g, ' ').trim();
}

function words(name: string): Set<string> {
  return new Set(
    name
      .toLowerCase()
      .replace(/[®™*†‡°^]/g, '')
      .split(/[^a-z0-9]+/)
      .filter((w) => w.length > 1),
  );
}

function likeness(truth: string, got: string): number {
  let s = ratio(norm(truth), norm(got));
  const wt = words(truth);
  const wg = words(got);
  if (wt.size > 0 && [...wt].every((w) => wg.has(w))) s = Math.max(s, 0.9);
  return s;
}

function flat(rows: Row[]): Row[] {
  return rows.flatMap((r) => [r, ...flat(r.members ?? [])]);
}

function sameAmount(a: Row, b: Row): boolean {
  if (a.amount === null || b.amount === null) return a.amount === null && b.amount === null;
  const ua = (a.unit ?? '').toLowerCase();
  const ub = (b.unit ?? '').toLowerCase();
  let x: number;
  let y: number;
  if (ua in MASS && ub in MASS) {
    x = a.amount * MASS[ua];
    y = b.amount * MASS[ub];
  } else if (ua === ub || (['kcal', 'cal', ''].includes(ua) && ['kcal', 'cal', ''].includes(ub))) {
    x = a.amount;
    y = b.amount;
  } else return false;
  return Math.abs(x - y) <= Math.max(0.011 * Math.abs(y), 1e-9);
}

function ingredients(text: string | null): string[] {
  return (text ?? '')
    .replace(/^.*?ingredients\s*:/is, '')
    .split(/[,.;]/)
    .map(norm)
    .filter(Boolean);
}

export type Score = { rows: number; found: number; right: number; servingOk: boolean; ingredients: number; ingredientsRead: number };

/** `read` is what the photos gave; `truth` is DSLD's label. */
export function score(read: Fields, truth: Fields): Score {
  const t = flat(truth.rows);
  const g = flat(read.rows);
  const pairs: [number, number, number][] = [];
  t.forEach((tr, i) => g.forEach((gr, j) => pairs.push([likeness(tr.name, gr.name), i, j])));
  pairs.sort((x, y) => y[0] - x[0] || y[1] - x[1] || y[2] - x[2]);
  const match = new Map<number, number>();
  const used = new Set<number>();
  for (const [s, i, j] of pairs) {
    if (s < 0.72) break;
    if (match.has(i) || used.has(j)) continue;
    match.set(i, j);
    used.add(j);
  }
  let right = 0;
  t.forEach((tr, i) => {
    const j = match.get(i);
    if (j !== undefined && sameAmount(g[j], tr)) right++;
  });
  const ti = ingredients(truth.otherIngredients);
  const gi = ingredients(read.otherIngredients);
  const ingredientsRead = ti.filter((x) => gi.some((y) => ratio(x, y) >= 0.8)).length;
  const servingOk = truth.servingG === null || (read.servingG !== null && Math.abs(read.servingG - truth.servingG) < 0.06);
  return { rows: t.length, found: match.size, right, servingOk, ingredients: ti.length, ingredientsRead };
}
