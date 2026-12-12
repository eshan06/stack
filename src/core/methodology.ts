/**
 * The method, as one document built from the rules: the in-app "How we score" page renders
 * it, and docs/methodology.md is written from it (a test keeps the file in step), so the two
 * always say the same thing, with the same citations as rules.json.
 *
 * Pure TypeScript with no React Native imports.
 */
import type { CleanRule, EverydayRules, EvidenceGrade, GainsRuleText, Rules, SafetyCheckId, SafetyRules, Source } from './rules';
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
  id: 'gains' | 'clean' | 'everyday' | 'avoid' | 'gains-adjustments';
  label: string;
  aside: string;
  intro?: string;
  rules: MethodRule[];
};

/** One supplement safety check: what passes, why, and where the rule comes from. */
export type MethodCheck = { id: SafetyCheckId; title: string; sub: string; body: string; sources: Source[] };

export type Methodology = {
  version: string;
  rulesVersion: string;
  updated: string;
  intro: string;
  sections: MethodSection[];
  safety: { label: string; aside: string; intro: string; checks: MethodCheck[] };
  /** How to read a score's colour. */
  bands: { range: string; meaning: string }[];
  /** The stack score, the weekly score and the Progress chart. */
  weeks: { label: string; items: { title: string; body: string }[] };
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

function everydayRule(e: EverydayRules): MethodRule {
  return {
    id: e.id,
    title: e.title,
    sub: e.sourcesShort,
    points: e.pointsText,
    grade: e.evidence.grade,
    gradeLabel: e.evidence.label,
    body: e.why,
    note: e.note,
    evidenceNote: e.evidence.note,
    sources: e.sources,
  };
}

function list(names: string[]): string {
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

function safetyChecks(s: SafetyRules): MethodCheck[] {
  const c = s.caffeine;
  const byId: Record<SafetyCheckId, MethodCheck> = {
    certification: {
      id: 'certification',
      title: s.certification.title,
      sub: 'A named testing program passes',
      body: `${s.certification.why} Programs we look for: ${list(s.certification.programs.map((p) => p.name))}. ${s.certification.text.passNote}`,
      sources: s.certification.sources,
    },
    heavyMetals: {
      id: 'heavyMetals',
      title: s.heavyMetals.title,
      sub: 'Links to published results only',
      body: s.heavyMetals.why,
      sources: [...s.heavyMetals.sources, ...s.heavyMetals.published.map((p) => p.source)],
    },
    blend: { id: 'blend', title: s.blend.title, sub: 'Flags doses a blend hides', body: s.blend.why, sources: s.blend.sources },
    caffeine: {
      id: 'caffeine',
      title: c.title,
      sub: `Under ${c.passBelowMg} mg passes, ${c.failAtMg} mg or more does not`,
      body: [c.why.pass, c.why.caution, c.why.fail].join(' '),
      sources: c.sources,
    },
    stimulants: {
      id: 'stimulants',
      title: s.stimulants.title,
      sub: `${s.stimulants.list.length} ingredients FDA has acted on`,
      body: `${s.stimulants.why} The list: ${list(s.stimulants.list.map((e) => e.name))}.`,
      sources: [...s.stimulants.list.map((e) => e.source), ...s.stimulants.sources],
    },
  };
  return s.order.map((id) => byId[id]);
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
        label: 'Clean: protein foods',
        aside: 'Most it can take',
        intro: `A product with at least ${rules.clean.everyday.proteinFoodAt} g of protein per 100 kcal, where Gains starts to give credit, is a protein food. It starts at 100 and loses points for sugar, fat and sodium per serving. The dye, Red No. 3, titanium dioxide and sweetener rules count for every food.`,
        rules: rules.clean.rules.filter((r) => r.applies !== 'opt-in').map(cleanRule),
      },
      {
        id: 'everyday',
        label: 'Clean: everyday foods',
        aside: 'Per 100 g',
        intro: 'Everything else, from chips to soda, is scored per 100 g, or 100 mL for a drink, so a small serving cannot hide a dense food.',
        rules: [everydayRule(rules.clean.everyday)],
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
    safety: {
      label: 'Supplement safety checks',
      aside: 'A list, not a score',
      intro:
        'Supplements also get five checks, each passed or not on what the label says. They never change the Clean or Gains score.',
      checks: safetyChecks(rules.safety),
    },
    weeks: {
      label: 'Your stack and your weeks',
      items: [
        {
          title: 'Stack score',
          body: 'The average Clean score of the products in your stack, each once. The Gains average takes only the products that have a Gains score.',
        },
        {
          title: 'This week',
          body: 'The average Clean score of every product you scanned this week, Sunday to Saturday, each counted once. A product you swapped away from that week counts as the swap, once you say you bought it. Your stack score is what you keep, so it can differ: a swap moves it when the product you swapped away from was in your stack.',
        },
        {
          title: 'The chart',
          body: 'One point a week. A week with fewer than 3 products, and this week so far, is drawn hollow, and the change from last week shows only when both weeks have at least 3. A week with no scans is a gap, not a zero. The dashed line is your stack score at the end of each week.',
        },
        {
          title: 'When the rules change',
          body: 'Every past week is worked out again under the rules and avoid list in use now, so weeks compare fairly. A tick marks the day this phone first used a change that moved that score.',
        },
        {
          title: 'Not a health score',
          body: 'These numbers rate labels, not you. Averages round half up.',
        },
      ],
    },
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
        title: 'Labels people photograph',
        body: 'When no database has a product, the text read from a label photo and checked by the person who took it. Kept with the date, and no name.',
        url: 'https://github.com/eshan06/stack/blob/main/docs/methodology.md#where-the-data-comes-from',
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
  // "Red No. 3" is one name, not the end of a sentence.
  const sentences = (text: string) => text.split(/(?<=[.!?])(?<!\bNo\.)\s+(?=[A-Z0-9"“(©])/).join('\n');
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
  lines.push(`## ${m.safety.label}`, '', sentences(m.safety.intro), '');
  for (const c of m.safety.checks) {
    lines.push(`### ${c.title}: ${c.sub}`, '', sentences(c.body), '', 'Sources:', '');
    for (const s of c.sources) lines.push(`- [${s.title}](${s.url}), ${s.detail}`);
    lines.push('');
  }
  lines.push(`## ${m.weeks.label}`, '');
  for (const w of m.weeks.items) lines.push(`### ${w.title}`, '', sentences(w.body), '');
  lines.push('## Where the data comes from', '');
  const item = (head: string, text: string) => `- ${head}: ${sentences(text).replace(/\n/g, '\n  ')}`;
  for (const d of m.data) lines.push(item(`**[${d.title}](${d.url})**`, d.body));
  lines.push('', '## Changes', '');
  for (const c of m.changes) lines.push(item(`**${c.version}**, ${c.date}`, c.summary));
  lines.push('');
  return lines.join('\n');
}
