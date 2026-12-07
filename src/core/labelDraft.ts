/**
 * A label read from photos: the text the phone read on its own (Apple Vision or ML Kit) is
 * sorted into these fields by the API, shown to the person to check, and once they confirm it
 * becomes a SupplementLabel. A confirmed label with a barcode is saved for the next person,
 * marked as contributed by a user, with the date and nothing about who.
 *
 * The same checks guard the model's answer and the confirmed label the app sends back, so a
 * malformed or oversized label never reaches the safety checks or the database.
 *
 * Pure TypeScript with no React Native imports, so the server can share it.
 */
import { normalizeUnit, servingWordFor, type FactRow, type SupplementLabel } from './supplement';

export type DraftMember = { name: string; amount: number | null; unit: string | null };

export type DraftRow = DraftMember & {
  /** A proprietary blend, matrix or complex. */
  blend: boolean;
  /** A blend's parts, as printed under it. */
  members: DraftMember[];
};

/** A field the reader was unsure of, such as "rows.2.amount", with a short note for the person. */
export type Unsure = { field: string; note: string };

export type LabelDraft = {
  name: string | null;
  brand: string | null;
  /** The serving as printed: "1 scoop (32 g)". */
  servingLabel: string | null;
  servingG: number | null;
  rows: DraftRow[];
  otherIngredients: string | null;
  /** Other printed lines that matter to the checks: seals, "third-party tested", warnings. */
  statements: string[];
  unsure: Unsure[];
};

/** Limits on what the API reads and stores. */
export const DRAFT_LIMITS = {
  /** Characters of text the phone may send from each photo. */
  textChars: 6000,
  rows: 80,
  members: 60,
  statements: 30,
  unsure: 30,
  shortText: 160,
  longText: 4000,
};

export type DraftResult = { ok: true; draft: LabelDraft } | { ok: false; error: string };

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

function text(v: unknown, max: number): string | null | undefined {
  if (v === null) return null;
  if (typeof v !== 'string') return undefined;
  const t = v.replace(/\s+/g, ' ').trim();
  if (t.length > max) return undefined;
  return t === '' ? null : t;
}

function amount(v: unknown): number | null | undefined {
  if (v === null) return null;
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 && v < 1e7 ? v : undefined;
}

function member(v: unknown): DraftMember | null {
  if (!isObj(v)) return null;
  const name = text(v.name, DRAFT_LIMITS.shortText);
  const a = amount(v.amount);
  const unit = text(v.unit, 20);
  if (!name || a === undefined || unit === undefined) return null;
  return { name, amount: a, unit: a === null ? null : unit };
}

/**
 * A blend's parts printed as one paragraph ("Coffee fruit extract, green tea extract, ...") can
 * come back as a single part with no amount, longer than a name may be. It becomes one part
 * per item, so every word stays for the banned-stimulant check; an item still too long, where
 * the photo lost its commas, is wrapped between words.
 */
function partsOf(v: unknown): unknown[] {
  if (!isObj(v) || v.amount !== null || typeof v.name !== 'string') return [v];
  if (v.name.replace(/\s+/g, ' ').trim().length <= DRAFT_LIMITS.shortText) return [v];
  return v.name
    .split(/[,;]/)
    .flatMap((item) => wrap(item.replace(/\s+/g, ' ').trim(), DRAFT_LIMITS.shortText))
    .filter((name) => /[a-z]/i.test(name))
    .map((name) => ({ name, amount: null, unit: null }));
}

function wrap(text: string, max: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    for (let w = word; w; w = w.slice(max)) {
      const piece = w.slice(0, max);
      if (line && line.length + 1 + piece.length > max) {
        lines.push(line);
        line = piece;
      } else {
        line = line ? `${line} ${piece}` : piece;
      }
    }
  }
  return line ? [...lines, line] : lines;
}

/** Checks a label draft, from the model or from the app, and returns it tidied. */
export function parseDraft(value: unknown): DraftResult {
  if (!isObj(value)) return { ok: false, error: 'draft' };
  const name = text(value.name, DRAFT_LIMITS.shortText);
  const brand = text(value.brand, DRAFT_LIMITS.shortText);
  const servingLabel = text(value.servingLabel, DRAFT_LIMITS.shortText);
  const servingG = amount(value.servingG);
  const other = text(value.otherIngredients, DRAFT_LIMITS.longText);
  if (name === undefined) return { ok: false, error: 'name' };
  if (brand === undefined) return { ok: false, error: 'brand' };
  if (servingLabel === undefined) return { ok: false, error: 'servingLabel' };
  if (servingG === undefined) return { ok: false, error: 'servingG' };
  if (other === undefined) return { ok: false, error: 'otherIngredients' };

  if (!Array.isArray(value.rows) || value.rows.length > DRAFT_LIMITS.rows) return { ok: false, error: 'rows' };
  const rows: DraftRow[] = [];
  const split: Unsure[] = [];
  for (const [index, r] of value.rows.entries()) {
    const m = member(r);
    if (!m || !isObj(r) || typeof r.blend !== 'boolean' || !Array.isArray(r.members)) return { ok: false, error: 'rows' };
    const parts = r.members.flatMap(partsOf);
    if (parts.length > DRAFT_LIMITS.members) return { ok: false, error: 'rows' };
    const members = parts.map(member);
    if (members.some((x) => x === null)) return { ok: false, error: 'rows' };
    if (parts.length > r.members.length) split.push({ field: `rows.${index}.amount`, note: 'A long list of parts. Check it against the label.' });
    rows.push({ ...m, blend: r.blend, members: members as DraftMember[] });
  }

  if (!Array.isArray(value.statements) || value.statements.length > DRAFT_LIMITS.statements) return { ok: false, error: 'statements' };
  const statements = value.statements.map((s) => text(s, DRAFT_LIMITS.shortText * 2));
  if (statements.some((s) => s === undefined)) return { ok: false, error: 'statements' };

  if (!Array.isArray(value.unsure) || value.unsure.length > DRAFT_LIMITS.unsure) return { ok: false, error: 'unsure' };
  const unsure: Unsure[] = [];
  for (const u of value.unsure) {
    if (!isObj(u)) return { ok: false, error: 'unsure' };
    const field = text(u.field, 60);
    const note = text(u.note, DRAFT_LIMITS.shortText);
    if (!field || !note) return { ok: false, error: 'unsure' };
    unsure.push({ field, note });
  }
  unsure.push(...split.slice(0, Math.max(0, DRAFT_LIMITS.unsure - unsure.length)));

  return {
    ok: true,
    draft: { name, brand, servingLabel, servingG, rows, otherIngredients: other, statements: statements.filter((s): s is string => !!s), unsure },
  };
}

function factRow(m: DraftMember, blend: boolean, members: DraftMember[]): FactRow {
  const unit = m.amount === null ? null : normalizeUnit(m.unit);
  return {
    name: m.name,
    group: null,
    forms: [],
    amount: m.amount === null || unit === null ? null : m.amount,
    unit,
    blend,
    members: members.map((x) => factRow(x, false, [])),
  };
}

/** A confirmed draft as the safety checks read it. `date` is YYYY-MM-DD. */
export function draftToLabel(code: string | null, draft: LabelDraft, date: string): SupplementLabel {
  return {
    code,
    name: draft.name,
    brand: draft.brand,
    servingLabel: draft.servingLabel,
    servingG: draft.servingG,
    servingWord: servingWordFor(draft.servingLabel),
    rows: draft.rows.map((r) => factRow(r, r.blend, r.members)),
    otherIngredients: draft.otherIngredients,
    // A photo cannot tell a printed seal from prose, so every line counts as the brand's words.
    statements: draft.statements.map((t) => ({ text: t, seal: false })),
    source: { kind: 'label-photo', date },
  };
}

/** The draft's JSON Schema, for the model's structured output. Every field is required; null means not on the label. */
export const DRAFT_JSON_SCHEMA = (() => {
  const nullable = (type: string) => ({ type: [type, 'null'] });
  const memberProps = { name: { type: 'string' }, amount: nullable('number'), unit: nullable('string') };
  const member = { type: 'object', additionalProperties: false, required: Object.keys(memberProps), properties: memberProps };
  const rowProps = { ...memberProps, blend: { type: 'boolean' }, members: { type: 'array', items: member } };
  return {
    type: 'object',
    additionalProperties: false,
    required: ['name', 'brand', 'servingLabel', 'servingG', 'rows', 'otherIngredients', 'statements', 'unsure'],
    properties: {
      name: nullable('string'),
      brand: nullable('string'),
      servingLabel: nullable('string'),
      servingG: nullable('number'),
      rows: { type: 'array', items: { type: 'object', additionalProperties: false, required: Object.keys(rowProps), properties: rowProps } },
      otherIngredients: nullable('string'),
      statements: { type: 'array', items: { type: 'string' } },
      unsure: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['field', 'note'],
          properties: { field: { type: 'string' }, note: { type: 'string' } },
        },
      },
    },
  } as const;
})();
