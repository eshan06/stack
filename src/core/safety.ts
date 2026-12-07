/**
 * The supplement safety checks: testing seal, heavy metals, proprietary blend, caffeine and
 * banned stimulants. Each reads a Supplement Facts label against the rules in rules/rules.json
 * and returns a status, the lines on this label that decided it, how we rate it, and sources.
 *
 * The checks are a list, never a score: they do not change the Clean or Gains score.
 * Wording follows the method: "we rate", never a verdict on a product's safety, and heavy
 * metals only ever link to results a lab or brand published.
 *
 * Pure TypeScript with no React Native imports, so the server can share it.
 */
import { bandFor } from './gains';
import { dsldLabelPageUrl } from './dsld';
import { formatDate } from './methodology';
import type {
  BannedStimulant,
  SafetyCheckId,
  SafetyRules,
  SafetyStatus,
  Source,
  TermMatch,
  TestingProgram,
} from './rules';
import { formatAmount, toMg, walkRows, type FactRow, type SupplementLabel } from './supplement';

/** One line under "On this label". */
export type LabelLine = {
  title: string;
  detail?: string;
  /** Right-hand value: an amount, or "Not listed". */
  value?: string;
  /** Colours the value or the dot: caution for a missing amount, fail for a banned ingredient. */
  tone?: 'pass' | 'caution' | 'fail';
};

export type CaffeineMeter = { mg: number; unknown: number; passBelowMg: number; failAtMg: number };

export type SafetyCheck = {
  id: SafetyCheckId;
  title: string;
  status: SafetyStatus;
  /** One line for the results list. */
  summary: string;
  /** The lines on this label that decided the result; never empty. */
  lines: LabelLine[];
  /** A short note under the lines, such as what a seal does and does not mean. */
  note?: string;
  /** How we rate it. */
  why: string;
  /** What a regulator says about what was found (banned stimulants). */
  authority?: string;
  /** Steps for the reader, such as checking a batch on the program's site. */
  steps?: { title: string; detail: string }[];
  /** Places the reader can look themselves: program searches, published results. */
  links: Source[];
  /** Where the rule and the label data come from; never empty. */
  sources: Source[];
  meter?: CaffeineMeter;
};

export type SafetyCard = {
  checks: SafetyCheck[];
  passed: number;
  total: number;
  /** "2 of 5 passed". */
  passedText: string;
  /** The label names a testing program. */
  seal: boolean;
  /** "DSLD label 298797" or "Label photo, Dec 4, 2026". */
  labelRef: string;
};

/** Fills {name} placeholders. */
export function fill(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) => (key in vars ? String(vars[key]) : whole));
}

/** Lower case, punctuation as spaces, padded: " 1 3 dimethylamylamine hcl ". */
export function matchable(text: string): string {
  return ` ${text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `;
}

function hasTerm(text: string, terms: string[]): boolean {
  const t = matchable(text);
  return terms.some((term) => t.includes(matchable(term)));
}

function rowText(row: FactRow): string {
  return [row.name, ...row.forms].join(' ');
}

function matches(row: FactRow, m: TermMatch): boolean {
  const group = (row.group ?? '').trim().toLowerCase();
  return (group !== '' && m.groups.includes(group)) || hasTerm(rowText(row), m.terms);
}

/** The label's own source link, when it has one. */
export function labelSource(label: SupplementLabel): Source | null {
  if (label.source.kind !== 'dsld') return null;
  const entered = label.source.entered ? `Entered ${formatDate(label.source.entered)} · ` : '';
  return { title: 'NIH DSLD: this label', detail: `${entered}dsld.od.nih.gov`, url: dsldLabelPageUrl(label.source.id) };
}

export function labelRef(label: SupplementLabel): string {
  return label.source.kind === 'dsld' ? `DSLD label ${label.source.id}` : `Label photo, ${formatDate(label.source.date)}`;
}

function withLabel(sources: Source[], label: SupplementLabel): Source[] {
  const own = labelSource(label);
  return own ? [...sources, own] : sources;
}

// ---------------------------------------------------------------- testing seal

function certification(label: SupplementLabel, rules: SafetyRules): SafetyCheck {
  const r = rules.certification;
  const named = new Map<string, { program: TestingProgram; seal: boolean }>();
  const claims: string[] = [];
  for (const st of label.statements) {
    let namesOne = false;
    for (const program of r.programs) {
      if (!hasTerm(st.text, program.terms)) continue;
      namesOne = true;
      const seen = named.get(program.id);
      named.set(program.id, { program, seal: (seen?.seal ?? false) || st.seal });
    }
    if (!namesOne && hasTerm(st.text, r.claimTerms) && !claims.includes(st.text)) claims.push(st.text);
  }
  const quote = (text: string) => `“${text}”`;
  const base = { id: 'certification' as const, title: r.title, why: r.why };

  if (named.size > 0) {
    const programs = [...named.values()];
    const names = programs.map((p) => p.program.name).join(' and ');
    return {
      ...base,
      status: 'pass',
      summary: fill(r.text.pass, { program: names }),
      lines: [
        ...programs.map((p) => ({ title: p.program.name, detail: p.seal ? r.text.sealDetail : r.text.claimDetail, tone: 'pass' as const })),
        ...claims.map((c) => ({ title: quote(c), detail: r.text.claimDetail })),
      ],
      note: r.text.passNote,
      steps: r.lotSteps.map((s) => ({ title: fill(s.title, { program: programs[0].program.name }), detail: s.detail })),
      links: programs.map((p) => p.program.search),
      sources: withLabel(r.sources, label),
    };
  }
  const vague = claims.length > 0;
  return {
    ...base,
    status: 'fail',
    summary: vague ? r.text.failVague : r.text.fail,
    lines: [
      { title: r.text.noneNamed, detail: r.text.noneNamedDetail, tone: 'fail' },
      ...claims.map((c) => ({ title: quote(c), detail: r.text.vagueDetail })),
    ],
    note: r.text.checkAnyway,
    links: r.searchWhenNone.flatMap((id) => r.programs.filter((p) => p.id === id).map((p) => p.search)),
    sources: withLabel(r.sources, label),
  };
}

// ---------------------------------------------------------------- heavy metals

function heavyMetals(label: SupplementLabel, rules: SafetyRules): SafetyCheck {
  const r = rules.heavyMetals;
  const brand = matchable(label.brand ?? '');
  const found = r.published.find((p) => p.brands.some((b) => brand.includes(matchable(b))));
  const base = { id: 'heavyMetals' as const, title: r.title, why: r.why };
  if (found) {
    return {
      ...base,
      status: 'published',
      summary: fill(r.text.published, { publisher: found.publisher }),
      lines: [{ title: found.source.title, detail: found.source.detail }],
      note: fill(r.text.publishedNote, { publisher: found.publisher }),
      links: [found.source],
      sources: withLabel(r.sources, label),
    };
  }
  return {
    ...base,
    status: 'none',
    summary: r.text.none,
    lines: [
      ...r.lookedAt.map((s) => ({ title: s.title, detail: s.detail })),
      { title: r.text.brandReports, detail: r.text.brandReportsNone },
    ],
    note: r.text.noneNote,
    steps: [{ title: label.brand ? fill(r.text.askBrand, { brand: label.brand }) : r.text.askAnyBrand, detail: '' }],
    links: r.lookedAt,
    sources: withLabel(r.sources, label),
  };
}

// ---------------------------------------------------------------- proprietary blend

/** Members of a blend that give no amount. */
function hiddenMembers(blend: FactRow): FactRow[] {
  // One ingredient under a total hides nothing: its dose is the total.
  if (blend.members.length === 1 && blend.amount !== null) return [];
  return blend.members.filter((m) => m.amount === null && !(m.blend && m.members.length > 0));
}

function sharePhrase(totalMg: number, servingG: number): string {
  const percent = (totalMg / (servingG * 1000)) * 100;
  if (percent < 0.5) return 'under half a percent';
  if (percent < 1) return 'under 1 percent';
  return `${Math.round(percent)} percent`;
}

function blend(label: SupplementLabel, rules: SafetyRules): SafetyCheck {
  const r = rules.blend;
  const all = walkRows(label.rows);
  const blends = all.filter(({ row }) => row.blend && row.members.length > 0);
  const hiding = blends.filter(({ row }) => hiddenMembers(row).length > 0);
  const base = { id: 'blend' as const, title: r.title, why: r.why, links: [] as Source[], sources: withLabel(r.sources, label) };

  if (hiding.length === 0) {
    return {
      ...base,
      status: 'pass',
      summary: blends.length > 0 ? r.text.pass : r.text.passNone,
      lines:
        blends.length > 0
          ? blends.map(({ row }) => ({
              title: row.name,
              detail: row.members.length === 1 ? r.text.memberOne : fill(r.text.memberCount, { count: row.members.length }),
              value: row.amount !== null ? formatAmount(row.amount, row.unit) : undefined,
              tone: 'pass' as const,
            }))
          : [{ title: r.text.passNone, tone: 'pass' }],
    };
  }

  const hiddenTotal = hiding.reduce((n, { row }) => n + hiddenMembers(row).length, 0);
  const one = hiding.length === 1 ? hiding[0].row : null;
  const doses = hiddenTotal === 1 ? r.text.doseOne : fill(r.text.doses, { count: hiddenTotal });
  const summary = one
    ? one.amount !== null
      ? fill(r.text.cautionOne, { doses, total: formatAmount(one.amount, one.unit) })
      : fill(r.text.cautionOneNoTotal, { doses })
    : fill(r.text.cautionMany, { doses, blends: hiding.length });

  const lines: LabelLine[] = [];
  const SHOWN = 3;
  for (const { row, parent } of hiding) {
    const hidden = hiddenMembers(row);
    const count = hidden.length === 1 ? r.text.memberOne : fill(r.text.memberCount, { count: hidden.length });
    const detail = [count, parent ? fill(r.text.inside, { parent: parent.name }) : null]
      .filter(Boolean)
      .join(', ');
    lines.push({ title: row.name, detail, value: row.amount !== null ? formatAmount(row.amount, row.unit) : undefined });
    for (const m of hidden.slice(0, SHOWN)) lines.push({ title: m.name, value: r.text.hiddenAmount, tone: 'caution' });
    if (hidden.length > SHOWN) lines.push({ title: fill(r.text.more, { count: hidden.length - SHOWN }), value: r.text.hiddenAmount, tone: 'caution' });
  }
  // Blends that list every dose, not counting those that only hold a hiding blend.
  const holders = new Set<FactRow>();
  for (const { row } of hiding) {
    let p = all.find((x) => x.row === row)?.parent ?? null;
    while (p) {
      holders.add(p);
      const parent: FactRow | null = all.find((x) => x.row === p)?.parent ?? null;
      p = parent;
    }
  }
  const listed = blends.filter(({ row }) => !hiding.some((h) => h.row === row) && !holders.has(row)).length;
  if (listed > 0) {
    lines.push({ title: listed === 1 ? r.text.otherListed : fill(r.text.othersListed, { count: listed }), detail: r.text.pass, tone: 'pass' });
  }

  const totalMg = one ? toMg(one.amount, one.unit) : null;
  const why =
    one && totalMg !== null && label.servingG && hiddenTotal > 1
      ? `${r.why} ${fill(r.share, {
          hidden: hiddenTotal,
          total: formatAmount(one.amount ?? 0, one.unit),
          percent: sharePhrase(totalMg, label.servingG),
          serving: label.servingWord,
        })}`
      : r.why;
  return { ...base, status: 'caution', summary, lines, why };
}

// ---------------------------------------------------------------- caffeine

type CaffeineSource = { row: FactRow; parent: FactRow | null; mg: number | null };

function caffeineSources(label: SupplementLabel, rules: SafetyRules): CaffeineSource[] {
  const { compounds, carriers } = rules.caffeine;
  const out: CaffeineSource[] = [];
  const visit = (rows: FactRow[], parent: FactRow | null) => {
    for (const row of rows) {
      const isCompound = matches(row, compounds);
      const childCompound = walkRows(row.members).some(({ row: m }) => matches(m, compounds));
      if (childCompound) {
        // Count the caffeine inside, not the row that holds it.
        visit(row.members, row.blend ? row : parent);
        continue;
      }
      if (isCompound) {
        out.push({ row, parent, mg: toMg(row.amount, row.unit) });
      } else if (!row.blend && matches(row, carriers)) {
        // A plant extract's own amount is not its caffeine.
        out.push({ row, parent, mg: null });
      }
      if (row.members.length > 0) visit(row.members, row.blend ? row : parent);
    }
  };
  visit(label.rows, null);
  return out;
}

function caffeine(label: SupplementLabel, rules: SafetyRules): SafetyCheck {
  const r = rules.caffeine;
  // Sources with an amount first, largest first; then those with none, in label order.
  const sources = caffeineSources(label, rules).sort((a, b) => (b.mg ?? -1) - (a.mg ?? -1));
  const mg = Math.round(sources.reduce((n, s) => n + (s.mg ?? 0), 0));
  const unknown = sources.filter((s) => s.mg === null).length;
  const serving = label.servingWord;
  const lines: LabelLine[] = sources.map((s) => ({
    title: s.row.name,
    detail: s.parent?.name,
    value: s.mg !== null ? `${Math.round(s.mg)} mg` : r.text.noAmount,
    tone: s.mg === null ? 'caution' : undefined,
  }));
  const meter = { mg, unknown, passBelowMg: r.passBelowMg, failAtMg: r.failAtMg };
  const base = { id: 'caffeine' as const, title: r.title, links: [] as Source[], sources: withLabel(r.sources, label) };

  if (sources.length === 0) {
    return { ...base, status: 'pass', summary: r.text.passNone, lines: [{ title: r.text.passNone, tone: 'pass' }], why: r.why.pass };
  }
  if (mg >= r.failAtMg) {
    return { ...base, status: 'fail', summary: fill(r.text.fail, { mg, serving }), lines, why: r.why.fail, meter };
  }
  if (unknown > 0) {
    const summary =
      mg > 0
        ? fill(r.text.cautionUnknown, { mg, unknown })
        : unknown === 1
          ? r.text.cautionOnlyUnknownOne
          : fill(r.text.cautionOnlyUnknown, { unknown });
    const unknownWord = unknown === 1 ? 'One source' : `${numberWord(unknown)} sources`;
    const why = mg >= r.passBelowMg ? `${r.why.caution} ${fill(r.why.unknown, { unknownWord, have: unknown === 1 ? 'has' : 'have', mg })}` : fill(r.why.unknown, { unknownWord, have: unknown === 1 ? 'has' : 'have', mg });
    return { ...base, status: 'caution', summary, lines, why, meter };
  }
  if (mg >= r.passBelowMg) {
    return { ...base, status: 'caution', summary: fill(r.text.caution, { mg, serving }), lines, why: r.why.caution, meter };
  }
  return { ...base, status: 'pass', summary: fill(r.text.pass, { mg, serving }), lines, why: r.why.pass, meter };
}

function numberWord(n: number): string {
  return ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'][n] ?? String(n);
}

// ---------------------------------------------------------------- banned stimulants

type StimulantFinding = { row: FactRow | null; parent: FactRow | null; entry: BannedStimulant; text: string };

function stimulantFindings(label: SupplementLabel, rules: SafetyRules): StimulantFinding[] {
  const list = rules.stimulants.list;
  const out: StimulantFinding[] = [];
  for (const { row, parent } of walkRows(label.rows)) {
    const entry = list.find((e) => matches(row, e));
    if (entry) out.push({ row, parent, entry, text: row.name });
  }
  // Other ingredients, for labels that list a stimulant there.
  if (label.otherIngredients) {
    for (const entry of list) {
      if (out.some((f) => f.entry.id === entry.id)) continue;
      if (hasTerm(label.otherIngredients, entry.terms)) out.push({ row: null, parent: null, entry, text: entry.name });
    }
  }
  return out;
}

function stimulants(label: SupplementLabel, rules: SafetyRules): SafetyCheck {
  const r = rules.stimulants;
  const found = stimulantFindings(label, rules);
  const base = { id: 'stimulants' as const, title: r.title, why: r.why, links: [] as Source[] };
  if (found.length === 0) {
    return { ...base, status: 'pass', summary: r.text.pass, lines: [{ title: r.text.pass, tone: 'pass' }], sources: withLabel(r.sources, label) };
  }
  const entries = [...new Map(found.map((f) => [f.entry.id, f.entry])).values()];
  return {
    ...base,
    status: 'fail',
    summary: entries.length === 1 ? fill(r.text.fail, { name: entries[0].name }) : fill(r.text.failMany, { count: entries.length }),
    lines: found.map((f) => ({
      title: f.row && !matchable(f.row.name).includes(matchable(f.entry.name)) ? `${f.row.name} (${f.entry.name})` : f.text,
      detail: f.parent ? fill(r.text.listedIn, { blend: f.parent.name }) : undefined,
      value: f.row?.amount != null ? formatAmount(f.row.amount, f.row.unit) : undefined,
      tone: 'fail',
    })),
    authority: entries.map((e) => e.says).join(' '),
    sources: withLabel([...entries.map((e) => e.source), ...r.sources], label),
  };
}

// ---------------------------------------------------------------- the card

const CHECKS: Record<SafetyCheckId, (label: SupplementLabel, rules: SafetyRules) => SafetyCheck> = {
  certification,
  heavyMetals,
  blend,
  caffeine,
  stimulants,
};

/**
 * Runs every check, in the rules' order. Returns null for a label with no Supplement Facts rows:
 * with nothing to read, no check can say anything.
 */
export function computeSafety(label: SupplementLabel, rules: SafetyRules): SafetyCard | null {
  if (label.rows.length === 0) return null;
  const checks = rules.order.map((id) => CHECKS[id](label, rules));
  const passed = checks.filter((c) => c.status === 'pass').length;
  return {
    checks,
    passed,
    total: checks.length,
    passedText: fill(rules.passedText, { passed, total: checks.length }),
    seal: checks.some((c) => c.id === 'certification' && c.status === 'pass'),
    labelRef: labelRef(label),
  };
}

/** Every check returned a result with evidence and a source: what "a full safety card" means. */
export function isFullCard(card: SafetyCard | null): card is SafetyCard {
  return !!card && card.checks.length === 5 && card.checks.every((c) => c.lines.length > 0 && c.sources.length > 0);
}

/** The line under the score: a banned stimulant overrides the Clean score's wording. */
export function supplementVerdict(card: SafetyCard, cleanScore: number | null, rules: SafetyRules): string {
  if (card.checks.some((c) => c.id === 'stimulants' && c.status === 'fail')) return rules.verdicts.stimulant;
  const band = cleanScore === null ? 'caution' : bandFor(cleanScore);
  const v = rules.verdicts[band];
  return card.seal ? v.seal : v.noSeal;
}
