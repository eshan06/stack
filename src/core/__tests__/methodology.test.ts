/// <reference types="node" />
import { readFileSync, writeFileSync } from 'fs';
import { join } from 'path';

import { RULES } from '../__fixtures__/rules';
import { buildMethodology, formatDate, methodologyMarkdown } from '../methodology';

const DOC = join(__dirname, '../../../docs/methodology.md');
const method = buildMethodology(RULES);

it('lists every rule in rules.json exactly once', () => {
  const ids = method.sections.flatMap((s) => s.rules.map((r) => r.id)).sort();
  const expected = [...RULES.gains.rules.map((r) => r.id), ...RULES.clean.rules.map((r) => r.id), RULES.clean.everyday.id].sort();
  expect(ids).toEqual(expected);
});

it('carries every source of every rule, with the same links as rules.json', () => {
  const sources = (rules: { sources: { url: string }[] }[]) => rules.flatMap((r) => r.sources.map((s) => s.url));
  const shown = sources(method.sections.flatMap((s) => s.rules));
  expect(shown).toEqual(expect.arrayContaining(sources([...RULES.gains.rules, ...RULES.clean.rules, RULES.clean.everyday])));
});

it('matches the approved method page: Gains parts, then the standard Clean rules', () => {
  expect(method.version).toBe('v1.4');
  expect(method.updated).toBe('Dec 12, 2026');
  const [gains, clean, everyday] = method.sections;
  expect(everyday.id).toBe('everyday');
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
  expect(clean.intro).toContain('at least 5 g of protein per 100 kcal');
});

it('names the everyday formula, its owner and the trademark, and shows no grade letters', () => {
  const everyday = method.sections.find((s) => s.id === 'everyday')!;
  expect(everyday.rules.map((r) => [r.id, r.title, r.sub, r.points])).toEqual([['E1', 'Everyday foods', 'Nutri-Score 2023 formula', '0 to 100']]);
  const [rule] = everyday.rules;
  expect(rule.body).toContain('published Nutri-Score 2023 formula');
  expect(rule.note).toBe(
    'Nutri-Score is a registered trademark of Santé publique France. We use its published formula only: stack is not affiliated with Santé publique France and does not show the Nutri-Score logo or grades.',
  );
  expect(rule.sources.map((s) => s.url)).toContain('https://www.ral.de/app/uploads/2024/12/nutri-score-faq.pdf');
  // The app's own scale, never the formula's letters.
  expect(JSON.stringify(method)).not.toMatch(/\bgrade [A-E]\b|Nutri-Score [A-E]\b/);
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
