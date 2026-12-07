/**
 * Edits a person makes on "Check what I read": typed amounts, the serving, the name. Each edit
 * of a field the reader was unsure of clears that doubt. Pure TypeScript.
 */
import type { DraftRow, LabelDraft } from './labelDraft';
import { normalizeUnit } from './supplement';

const UNITS = new Set(['g', 'mg', 'mcg', 'kcal', 'IU']);

export type AmountInput = { amount: number | null; unit: string | null };

/**
 * "25 g", "25g", "25" (keeps the unit it had), "1,200 mg", or "" / "none" for no amount.
 * Returns null for text that is not an amount.
 */
export function parseAmount(text: string, unitBefore: string | null): AmountInput | null {
  const t = text.trim().toLowerCase().replace(/,/g, '');
  if (t === '' || t === 'none' || t === 'none listed' || t === 'not listed') return { amount: null, unit: null };
  const m = /^(\d+(?:\.\d+)?)\s*([a-zµ]+)?$/.exec(t);
  if (!m) return null;
  const unit = m[2] ? normalizeUnit(m[2]) : unitBefore;
  if (m[2] && !UNITS.has(unit ?? '')) return null;
  return { amount: Number(m[1]), unit };
}

/** "25 g", "120" for calories, "None listed" for no amount. */
export function amountText(row: Pick<DraftRow, 'amount' | 'unit'>): string {
  if (row.amount === null) return 'None listed';
  if (!row.unit || row.unit === 'kcal') return String(row.amount);
  return `${row.amount} ${row.unit}`;
}

/** The serving's weight in grams, from "1 scoop (32 g)". */
export function servingGrams(label: string | null): number | null {
  const m = label ? /(\d+(?:\.\d+)?)\s*g\b/i.exec(label) : null;
  return m ? Number(m[1]) : null;
}

const without = (unsure: LabelDraft['unsure'], ...fields: string[]) => unsure.filter((u) => !fields.includes(u.field));

export function setRowAmount(draft: LabelDraft, index: number, input: AmountInput): LabelDraft {
  const rows = draft.rows.map((r, i) => (i === index ? { ...r, amount: input.amount, unit: input.amount === null ? null : input.unit } : r));
  return { ...draft, rows, unsure: without(draft.unsure, `rows.${index}.amount`) };
}

export function setServing(draft: LabelDraft, label: string): LabelDraft {
  const text = label.trim() || null;
  return { ...draft, servingLabel: text, servingG: servingGrams(text), unsure: without(draft.unsure, 'servingLabel', 'servingG') };
}

export function setText(draft: LabelDraft, field: 'name' | 'otherIngredients', value: string): LabelDraft {
  return { ...draft, [field]: value.replace(/\s+/g, ' ').trim() || null, unsure: without(draft.unsure, field) };
}

const CAFFEINE = /\bcaffeine\b/i;

/** True when no row names caffeine, so "Caffeine: None listed" is worth confirming. */
export function listsNoCaffeine(draft: LabelDraft): boolean {
  return !draft.rows.some((r) => CAFFEINE.test(r.name) || r.members.some((m) => CAFFEINE.test(m.name)));
}

/** Adds the caffeine the person typed in when the reader found none. */
export function addCaffeine(draft: LabelDraft, input: AmountInput): LabelDraft {
  if (input.amount === null) return draft;
  return { ...draft, rows: [...draft.rows, { name: 'Caffeine', amount: input.amount, unit: input.unit ?? 'mg', blend: false, members: [] }] };
}

/** The unsure note for a field, if the reader left one. */
export function unsureNote(draft: LabelDraft, field: string): string | null {
  return draft.unsure.find((u) => u.field === field)?.note ?? null;
}

export const NO_AMOUNT_NOTE = 'No amount in the photo. Check the label.';

/**
 * The note on a row of Check what I read: the reader's own, or, for an ingredient with no
 * amount, a nudge to look. A photo can lose a number (a coloured cell, a glare) and the reader
 * can't tell that from a label that prints none. A blend's missing total is common, so not.
 */
export function rowNote(draft: LabelDraft, index: number): string | null {
  const row = draft.rows[index];
  const own = unsureNote(draft, `rows.${index}.amount`) ?? unsureNote(draft, `rows.${index}`);
  return own ?? (row && row.amount === null && !row.blend ? NO_AMOUNT_NOTE : null);
}
