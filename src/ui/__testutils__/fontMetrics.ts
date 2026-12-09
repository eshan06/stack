/**
 * Advance widths from a TrueType font file, enough to measure a line of text the way iOS lays it
 * out before kerning: each character's advance at the font size, plus the letter spacing after it.
 * Also the font's natural line height, which iOS gives a line whose style sets no lineHeight.
 */
import { readFileSync } from 'fs';

export type Font = {
  unitsPerEm: number;
  /** The font's line height with no lineHeight set, in ems: its ascender, descender and line gap. */
  naturalLine: number;
  advance: (char: string) => number;
};

export function loadFont(path: string): Font {
  const buf = readFileSync(path);
  const tables = new Map<string, number>();
  const count = buf.readUInt16BE(4);
  for (let i = 0; i < count; i++) {
    const at = 12 + i * 16;
    tables.set(buf.toString('latin1', at, at + 4), buf.readUInt32BE(at + 8));
  }
  const table = (tag: string) => {
    const at = tables.get(tag);
    if (at === undefined) throw new Error(`${path} has no ${tag} table`);
    return at;
  };
  const unitsPerEm = buf.readUInt16BE(table('head') + 18);
  const metrics = buf.readUInt16BE(table('hhea') + 34);
  const hmtx = table('hmtx');
  const advanceOf = (glyph: number) => buf.readUInt16BE(hmtx + 4 * Math.min(glyph, metrics - 1));

  // The Unicode BMP subtable (platform 3, encoding 1, format 4) maps characters to glyphs.
  const cmap = table('cmap');
  let sub = -1;
  for (let i = 0; i < buf.readUInt16BE(cmap + 2); i++) {
    const at = cmap + 4 + i * 8;
    if (buf.readUInt16BE(at) === 3 && buf.readUInt16BE(at + 2) === 1) sub = cmap + buf.readUInt32BE(at + 4);
  }
  if (sub < 0 || buf.readUInt16BE(sub) !== 4) throw new Error(`${path} has no format 4 Unicode cmap`);
  const segs = buf.readUInt16BE(sub + 6) / 2;
  const ends = sub + 14;
  const starts = ends + segs * 2 + 2;
  const deltas = starts + segs * 2;
  const offsets = deltas + segs * 2;
  const glyphOf = (code: number): number => {
    for (let s = 0; s < segs; s++) {
      if (code > buf.readUInt16BE(ends + s * 2)) continue;
      const start = buf.readUInt16BE(starts + s * 2);
      if (code < start) return 0;
      const delta = buf.readInt16BE(deltas + s * 2);
      const offset = buf.readUInt16BE(offsets + s * 2);
      if (offset === 0) return (code + delta) & 0xffff;
      const g = buf.readUInt16BE(offsets + s * 2 + offset + (code - start) * 2);
      return g === 0 ? 0 : (g + delta) & 0xffff;
    }
    return 0;
  };
  const hhea = table('hhea');
  const naturalLine = (buf.readInt16BE(hhea + 4) - buf.readInt16BE(hhea + 6) + buf.readInt16BE(hhea + 8)) / unitsPerEm;
  return { unitsPerEm, naturalLine, advance: (char) => advanceOf(glyphOf(char.codePointAt(0)!)) };
}

/** The width of one line of text at a font size, with letter spacing after every character. */
export function lineWidth(font: Font, text: string, fontSize: number, letterSpacing = 0): number {
  let units = 0;
  for (const char of text) units += font.advance(char);
  return (units * fontSize) / font.unitsPerEm + letterSpacing * [...text].length;
}
