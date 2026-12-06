/**
 * The method, as one document built from the rules: the in-app "How we score" page renders
 * it, and docs/methodology.md is written from it (a test keeps the file in step), so the two
 * always say the same thing, with the same citations as rules.json.
 *
 * Pure TypeScript with no React Native imports.
 */
import type { CleanRule, EvidenceGrade, GainsRuleText, Rules, Source } from './rules';
import { methodVersion } from './rules';

export const MINUS = '−';

export type MethodRule = {
  id: string;
  title: string;
  /** One short line under the title. */
  sub: string;
  /** Points, as the row shows them: "50 pts", "−25". */
  points: string;
  grade: EvidenceGrade;
  gradeLabel: string;
  /** What the rule does and why, in full. */
  body: string;
  note?: string;
  evidenceNote: string;
  sources: Source[];
};

export type MethodSection = {
  id: 'gains' | 'clean' | 'avoid' | 'gains-adjustments';
  label: string;
  aside: string;
  intro?: string;
  rules: MethodRule[];
};

export type Methodology = {
  version: string;
  rulesVersion: string;
  updated: string;
  intro: string;
  sections: MethodSection[];
  /** How to read a score's colour. */
  bands: { range: string; meaning: string }[];
  data: { title: string; body: string; url: string }[];
  changes: { version: string; date: string; summary: string }[];
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2026-12-06" as "Dec 6, 2026". */
export function formatDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number);
  return `${MONTHS[m - 1]} ${d}, ${y}`;
}

export function maxPoints(rule: CleanRule): number {
  return rule.kind === 'nutrient' ? rule.points.high : rule.points;
}

function gainsRule(rule: GainsRuleText, sub: string, points: string): MethodRule {
  return {
    id: rule.id,
    title: rule.title,
    sub,
    points,
    grade: rule.evidence.grade,
    gradeLabel: rule.evidence.label,
    body: rule.summary,
    evidenceNote: rule.evidence.note,
    sources: rule.sources,
  };
}

function cleanRule(rule: CleanRule): MethodRule {
  return {
    id: rule.id,
    title: rule.title,
    sub: rule.applies === 'opt-in' ? (rule.avoid?.detail ?? rule.sourcesShort) : rule.sourcesShort,
    points: `${MINUS}${maxPoints(rule)}`,
    grade: rule.evidence.grade,
    gradeLabel: rule.evidence.label,
    body: rule.why,
    note: rule.note,
    evidenceNote: rule.evidence.note,
    sources: rule.sources,
  };
}

export function buildMethodology(rules: Rules): Methodology {
  const g = rules.gains;
  const byId = Object.fromEntries(g.rules.map((r) => [r.id, r]));
  const parts = g.parts;
  const gainsParts = [
    gainsRule(byId.G2, `Full at ${parts.density.fullAt} g, after quality`, `${parts.density.points} pts`),
    gainsRule(byId.G3, `Full at ${parts.perServing.fullAt} g`, `${parts.perServing.points} pts`),
    gainsRule(byId.G4, `Full at ${parts.leucine.fullAt} g`, `${parts.leucine.points} pts`),
  ];
  const adjustments = [
    gainsRule(byId.G1, 'Whey, milk, casein, egg in full', `× Q`),
    gainsRule(byId.G5, 'Glycine, taurine, creatine and more', `Max ${g.spikingCap}`),
  ];
  const scale = g.categoryScale;

  return {
    version: `v${methodVersion(rules)}`,
    rulesVersion: rules.version,
    updated: formatDate(rules.updated),
    intro:
      'Two scores, both from the label. Every product gets the same rules, and every rule has a source. Scores are never for sale.',
    sections: [
      { id: 'gains', label: 'Gains: protein value', aside: '0 to 100', rules: gainsParts },
      {
        id: 'clean',
        label: 'Clean: starts at 100',
        aside: 'Most it can take',
        rules: rules.clean.rules.filter((r) => r.applies !== 'opt-in').map(cleanRule),
      },
      {
        id: 'avoid',
        label: 'Your avoid list',
        aside: 'Your score only',
        intro: 'Off until you pick them. Each pick takes points off your own Clean score, never the standard one.',
        rules: rules.clean.rules.filter((r) => r.applies === 'opt-in').map(cleanRule),
      },
      {
        id: 'gains-adjustments',
        label: 'Gains: adjustments',
        aside: 'Before the parts',
        intro: `Bars are scored against bars, where ${scale.bar.fullAt} points on one scale shows as 100, and powders against powders, where ${scale.powder.fullAt} does.`,
        rules: adjustments,
      },
    ],
    bands: [
      { range: '80 to 100', meaning: 'Good. Keep it.' },
      { range: '50 to 79', meaning: 'Fine, now and then.' },
      { range: '0 to 49', meaning: 'Not a pick.' },
    ],
    data: [
      {
        title: 'USDA FoodData Central',
        body: 'Packaged foods, from labels brands send in. Public domain.',
        url: 'https://fdc.nal.usda.gov',
      },
      {
        title: 'NIH Dietary Supplement Label Database',
        body: 'Supplement Facts labels. Public domain; no NIH endorsement is implied.',
        url: 'https://dsld.od.nih.gov',
      },
      {
        title: 'Open Food Facts',
        body: 'Used only when neither has the product. © Open Food Facts contributors, under the Open Database License. Kept as fetched, never merged with the others.',
        url: 'https://world.openfoodfacts.org',
      },
    ],
    changes: rules.changes.map((c) => ({ version: c.version, date: formatDate(c.date), summary: c.summary })),
  };
}

/** docs/methodology.md. Each sentence on its own line, as the repository's Markdown is written. */
export function methodologyMarkdown(m: Methodology): string {
  const lines: string[] = [];
  const sentences = (text: string) => text.split(/(?<=[.!?])\s+(?=[A-Z0-9"“(©])/).join('\n');
  lines.push(
    '# How stack scores',
    '',
    `Method ${m.version} (rules ${m.rulesVersion}), updated ${m.updated}.`,
    '',
    '<!-- Generated from rules/rules.json by src/core/methodology.ts. Edit those, then run: npm run docs:methodology -->',
    '',
    sentences(m.intro),
    'The app shows this same page under Profile, How we score.',
    '',
    '## Reading a score',
    '',
    '| Score | Meaning |',
    '|---|---|',
    ...m.bands.map((b) => `| ${b.range} | ${b.meaning} |`),
    '',
  );
  for (const section of m.sections) {
    lines.push(`## ${section.label.charAt(0).toUpperCase()}${section.label.slice(1)}`, '');
    if (section.intro) lines.push(sentences(section.intro), '');
    for (const r of section.rules) {
      lines.push(`### ${r.title} (${r.id}): ${r.points}`, '', sentences(r.body));
      if (r.note) lines.push(sentences(r.note));
      lines.push('', `Evidence: **${r.gradeLabel}**.`, sentences(r.evidenceNote), '', 'Sources:', '');
      for (const s of r.sources) lines.push(`- [${s.title}](${s.url}), ${s.detail}`);
      lines.push('');
    }
  }
  lines.push('## Where the data comes from', '');
  const item = (head: string, text: string) => `- ${head}: ${sentences(text).replace(/\n/g, '\n  ')}`;
  for (const d of m.data) lines.push(item(`**[${d.title}](${d.url})**`, d.body));
  lines.push('', '## Changes', '');
  for (const c of m.changes) lines.push(item(`**${c.version}**, ${c.date}`, c.summary));
  lines.push('');
  return lines.join('\n');
}
