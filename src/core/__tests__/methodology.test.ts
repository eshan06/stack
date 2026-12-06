/// <reference types="node" />
import { readFileSync, writeFileSync } from 'fs';
import { join } from 'path';

import { RULES } from '../__fixtures__/rules';
import { buildMethodology, formatDate, methodologyMarkdown } from '../methodology';

const DOC = join(__dirname, '../../../docs/methodology.md');
const method = buildMethodology(RULES);

it('lists every rule in rules.json exactly once', () => {
  const ids = method.sections.flatMap((s) => s.rules.map((r) => r.id)).sort();
  const expected = [...RULES.gains.rules.map((r) => r.id), ...RULES.clean.rules.map((r) => r.id)].sort();
  expect(ids).toEqual(expected);
});

it('carries every source of every rule, with the same links as rules.json', () => {
  const sources = (rules: { sources: { url: string }[] }[]) => rules.flatMap((r) => r.sources.map((s) => s.url));
  const shown = sources(method.sections.flatMap((s) => s.rules));
  expect(shown).toEqual(expect.arrayContaining(sources([...RULES.gains.rules, ...RULES.clean.rules])));
});

it('matches the approved method page: Gains parts, then the standard Clean rules', () => {
  expect(method.version).toBe('v1.0');
  expect(method.updated).toBe('Dec 6, 2026');
  const [gains, clean] = method.sections;
  expect(gains.rules.map((r) => [r.title, r.sub, r.points])).toEqual([
    ['Protein per 100 kcal', 'Full at 18 g, after quality', '50 pts'],
    ['Protein per serving', 'Full at 25 g', '30 pts'],
    ['Leucine, estimated', 'Full at 2.5 g', '20 pts'],
  ]);
  expect(clean.rules.map((r) => [r.title, r.sub, r.points])).toEqual([
    ['Added sugars', 'FDA, Dietary Guidelines', '−25'],
    ['Saturated fat', 'FDA, American Heart Assn.', '−15'],
    ['Sodium', 'FDA front-of-pack proposal', '−10'],
    ['Certified dyes', 'FDA, California OEHHA', '−10'],
    ['Red No. 3', 'FDA revoked its use in food', '−20'],
    ['Titanium dioxide', 'Not allowed in EU food', '−10'],
    ['Sweeteners', 'WHO, Dietary Guidelines', '−5'],
  ]);
});

it('formats dates the way the app shows them', () => {
  expect(formatDate('2026-12-06')).toBe('Dec 6, 2026');
  expect(formatDate('2027-01-15')).toBe('Jan 15, 2027');
});

it('is what docs/methodology.md says (run "npm run docs:methodology" after changing the rules)', () => {
  const markdown = methodologyMarkdown(method);
  if (process.env.UPDATE_DOCS === '1') writeFileSync(DOC, markdown);
  expect(readFileSync(DOC, 'utf8')).toBe(markdown);
});
