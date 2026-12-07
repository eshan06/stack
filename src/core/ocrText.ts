/**
 * Turns the lines a phone's text recognizer found in a photo into text in reading order. A
 * facts panel is a table: the name sits on the left and the amount on the right of one row,
 * and recognizers often return them as separate lines. Lines whose middles sit at the same
 * height become one row, left to right, so "Protein" and "25 g" stay together.
 *
 * Pure TypeScript with no React Native imports.
 */
export type OcrLine = { text: string; x: number; y: number; width: number; height: number };

/** Characters kept from one photo; the API refuses more. */
export const OCR_MAX_CHARS = 6000;

export function linesToText(lines: OcrLine[]): string {
  const usable = lines.filter((l) => l.text.trim() !== '' && l.height > 0);
  if (usable.length === 0) return '';
  const heights = usable.map((l) => l.height).sort((a, b) => a - b);
  const typical = heights[Math.floor(heights.length / 2)];
  const mid = (l: OcrLine) => l.y + l.height / 2;

  const rows: OcrLine[][] = [];
  for (const line of [...usable].sort((a, b) => mid(a) - mid(b))) {
    const row = rows[rows.length - 1];
    const rowMid = row ? row.reduce((s, l) => s + mid(l), 0) / row.length : 0;
    if (row && Math.abs(mid(line) - rowMid) <= typical * 0.5) row.push(line);
    else rows.push([line]);
  }
  return rows
    .map((row) =>
      row
        .sort((a, b) => a.x - b.x)
        .map((l) => l.text.trim())
        .join('  '),
    )
    .join('\n')
    .slice(0, OCR_MAX_CHARS);
}
