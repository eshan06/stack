/**
 * A Supplement Facts label, as the safety checks read it: the panel's rows (with blends and
 * their members), the other ingredients, and the label's own statements (seals, claims,
 * warnings). It comes from NIH DSLD or from a label photo the user confirmed.
 *
 * DSLD data are in the public domain (CC0 1.0). Use of the NIH logo is not allowed, and
 * nothing here suggests NIH endorses the app.
 * Pure TypeScript with no React Native imports, so the server can share it.
 */
import type { CleanInput } from './clean';
import { dsldQuantity, dsldServing, ingredientList, type DsldLabel, type DsldRow } from './dsld';
import { labelRound } from './product';
import { tidyName } from './names';

/** One row of the Supplement Facts panel. A blend's members are its own rows. */
export type FactRow = {
  /** As printed. */
  name: string;
  /** DSLD's ingredient group ("Caffeine", "Green Tea"); null for label photos. */
  group: string | null;
  /** Forms and sources printed with it, such as "as Caffeine Anhydrous". */
  forms: string[];
  /** Per serving; null when the label gives no amount (DSLD "NP"). */
  amount: number | null;
  /** 'mg', 'g', 'mcg', 'kcal', 'IU' or the unit as printed; null with no amount. */
  unit: string | null;
  /** A proprietary blend, matrix or complex: DSLD's own "blend" rows. */
  blend: boolean;
  members: FactRow[];
};

/** One printed line. `seal` is true for DSLD's "Seals/Symbols" lines: a logo or seal, not prose. */
export type LabelStatement = { text: string; seal: boolean };

export type LabelSource =
  | { kind: 'dsld'; id: number; entered: string | null }
  /** Read from photos and confirmed by a user; `date` is YYYY-MM-DD. */
  | { kind: 'label-photo'; date: string };

export type SupplementLabel = {
  /** Canonical barcode, or null for a label scored once without one. */
  code: string | null;
  /** Assigned once when a label read from photos without a barcode is first saved. */
  localId?: string;
  name: string | null;
  brand: string | null;
  /** The serving as printed, such as "1 scoop (28.7 g)". */
  servingLabel: string | null;
  /** The serving's weight in grams, when the label gives one. */
  servingG: number | null;
  /** One word for "a scoop", "a serving". */
  servingWord: string;
  rows: FactRow[];
  /** "Other ingredients" as printed. */
  otherIngredients: string | null;
  /** Everything else printed on the label: seals, claims and warnings, one line each. */
  statements: LabelStatement[];
  source: LabelSource;
};

/** What a label is kept under: its barcode, else the id given when it was saved; null for neither. */
export function labelKey(label: Pick<SupplementLabel, 'code' | 'localId'>): string | null {
  return label.code ?? label.localId ?? null;
}

/** A fresh id for a label read from photos without a barcode. */
export function newLocalId(): string {
  return `photo-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

/** Units as one short form. */
export function normalizeUnit(unit: string | undefined | null): string | null {
  const u = (unit ?? '').toLowerCase().replace(/[{}]/g, '').trim();
  if (!u || u === 'np') return null;
  if (u.startsWith('gram') || u === 'g') return 'g';
  if (u === 'mg' || u.startsWith('milligram')) return 'mg';
  if (u === 'mcg' || u === 'µg' || u.startsWith('microgram')) return 'mcg';
  if (u.startsWith('calorie') || u === 'kcal') return 'kcal';
  if (u === 'iu') return 'IU';
  return u;
}

/** A mass in milligrams, or null for a missing amount or a unit that is not a mass. */
export function toMg(amount: number | null, unit: string | null): number | null {
  if (amount === null) return null;
  if (unit === 'mg') return amount;
  if (unit === 'g') return amount * 1000;
  if (unit === 'mcg') return amount / 1000;
  return null;
}

/** "100 mg", "6.5 g", "500 mcg". */
export function formatAmount(amount: number, unit: string | null): string {
  const n = Math.round(amount * 100) / 100;
  return `${n.toLocaleString('en-US', { maximumFractionDigits: 2 })}${unit ? ` ${unit}` : ''}`;
}

/** The serving's unit as one word: "scoop", "packet", "serving". */
export function servingWordFor(text: string | null | undefined): string {
  const t = (text ?? '').toLowerCase();
  if (/\bscoops?\b/.test(t)) return 'scoop';
  if (/\b(packets?|sticks?|sachets?)\b/.test(t)) return 'packet';
  if (/\b(bottles?|cans?)\b/.test(t)) return t.includes('can') ? 'can' : 'bottle';
  return 'serving';
}

function quantityOf(row: DsldRow, column: number | null): { amount: number | null; unit: string | null } {
  const q = dsldQuantity(row, column);
  const unit = normalizeUnit(q?.unit);
  if (!q || unit === null || typeof q.quantity !== 'number' || !Number.isFinite(q.quantity)) return { amount: null, unit: null };
  return { amount: q.quantity, unit };
}

function factRow(row: DsldRow, column: number | null): FactRow {
  const blend = (row.category ?? '').toLowerCase() === 'blend';
  const forms = (row.forms ?? []).map((f) => f.name?.trim() ?? '').filter(Boolean);
  const nested = (row.nestedRows ?? []).map((r) => factRow(r, column));
  // A blend that lists its parts only as forms gives none of their amounts.
  const members =
    blend && nested.length === 0
      ? forms.map((name) => ({ name, group: null, forms: [], amount: null, unit: null, blend: false, members: [] }))
      : nested;
  return {
    name: row.name?.trim() ?? '',
    group: row.ingredientGroup?.trim() || null,
    forms: blend && nested.length === 0 ? [] : forms,
    ...quantityOf(row, column),
    blend,
    members,
  };
}

/** Statement types that say nothing about the product itself. */
const SKIPPED_STATEMENTS = new Set(['fda disclaimer statement']);

/** A DSLD label as the safety checks read it. */
export function parseDsldSupplement(code: string | null, label: DsldLabel): SupplementLabel {
  const serving = label.servingSizes?.find((s) => (s.order ?? 1) === 1);
  const printed = dsldServing(label);
  const statements = (label.statements ?? [])
    .filter((s) => !SKIPPED_STATEMENTS.has((s.type ?? '').trim().toLowerCase()))
    .flatMap((s) => {
      const seal = (s.type ?? '').trim().toLowerCase().startsWith('seals');
      return (s.notes ?? '')
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
        .map((text) => ({ text, seal }));
    });
  return {
    code,
    name: tidyName(label.fullName),
    brand: tidyName(label.brandName),
    servingLabel: printed.label,
    servingG: printed.grams,
    servingWord: servingWordFor(serving?.notes ?? serving?.unit),
    rows: (label.ingredientRows ?? []).map((r) => factRow(r, printed.column)),
    otherIngredients: ingredientList(label),
    statements,
    source: { kind: 'dsld', id: label.id, entered: entryDate(label) },
  };
}

function entryDate(label: DsldLabel): string | null {
  const entered = label.events?.find((e) => (e.type ?? '').toLowerCase().includes('entered'))?.date;
  return entered ?? label.entryDate ?? null;
}

/** Every row, members included, with the blend each sits in (null at the top). */
export function walkRows(rows: FactRow[], parent: FactRow | null = null): { row: FactRow; parent: FactRow | null }[] {
  return rows.flatMap((row) => [{ row, parent }, ...walkRows(row.members, row)]);
}

function nutrient(label: SupplementLabel, names: string[], unit: 'g' | 'mg'): number | null {
  const found = walkRows(label.rows).find(({ row }) => names.includes(row.name.trim().toLowerCase()));
  if (!found) return null;
  const mg = toMg(found.row.amount, found.row.unit);
  if (mg === null) return null;
  return unit === 'g' ? mg / 1000 : mg;
}

/**
 * What the Clean score reads from a supplement label: the nutrients the panel lists and the
 * other ingredients, where sweeteners, dyes and additives are printed.
 */
export function cleanInputFromSupplement(label: SupplementLabel): CleanInput {
  const round = (v: number | null, f: (n: number) => number) => (v === null ? null : f(v));
  return {
    addedSugarG: round(nutrient(label, ['added sugars', 'includes added sugars'], 'g'), labelRound.grams),
    satFatG: round(nutrient(label, ['saturated fat'], 'g'), labelRound.fat),
    sodiumMg: round(nutrient(label, ['sodium'], 'mg'), labelRound.sodium),
    sugarAlcoholG: round(nutrient(label, ['sugar alcohol', 'sugar alcohols'], 'g'), labelRound.grams),
    ingredients: label.otherIngredients,
  };
}

/** The product's name with its brand, for headings: "Kaged Pre-Kaged Grape". */
export function supplementTitle(label: Pick<SupplementLabel, 'name' | 'brand'>): string {
  const name = label.name;
  if (!name) return label.brand ?? 'This supplement';
  if (!label.brand) return name;
  return name.toLowerCase().startsWith(label.brand.toLowerCase()) ? name : `${label.brand} ${name}`;
}
