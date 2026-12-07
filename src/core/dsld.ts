/**
 * Reading NIH Dietary Supplement Label Database (DSLD) labels into a Product. DSLD holds
 * Supplement Facts labels: many protein powders sold as supplements are only here.
 * Amounts on a DSLD label are already per serving, as printed.
 *
 * DSLD data are in the public domain (CC0 1.0). Use of the NIH logo is not allowed, and
 * nothing here suggests NIH endorses the app.
 * Pure TypeScript with no React Native imports, so the server can share it.
 */

import { normalizeBarcode } from './barcode';
import { labelRound, type Product } from './product';
import { tidyName } from './usda';

export const DSLD_API_URL = 'https://api.ods.od.nih.gov/dsld/v9';

export type DsldQuantity = { servingSizeOrder?: number; quantity?: number | null; unit?: string; operator?: string };

export type DsldRow = {
  name?: string;
  category?: string;
  ingredientGroup?: string;
  quantity?: DsldQuantity[];
  nestedRows?: DsldRow[];
  /** Forms and sources printed with the row; a blend with no nested rows lists its parts here. */
  forms?: { order?: number; name?: string }[];
};

/** A printed statement: seals, claims, warnings, directions. */
export type DsldStatement = { type?: string; notes?: string };

export type DsldLabel = {
  id: number;
  fullName?: string;
  brandName?: string;
  upcSku?: string | null;
  offMarket?: number;
  entryDate?: string;
  physicalState?: { langualCode?: string; langualCodeDescription?: string };
  servingSizes?: { order?: number; minQuantity?: number; unit?: string; notes?: string }[];
  ingredientRows?: DsldRow[];
  otheringredients?: { text?: string | null; ingredients?: DsldOtherIngredient[] } | null;
  statements?: DsldStatement[];
  /** Label history; "Date entered into DSLD" is when NIH added it. */
  events?: { type?: string; date?: string }[];
};

export type DsldOtherIngredient = { order?: number; name?: string; forms?: { order?: number; name?: string }[] };

export type DsldSearchResponse = { hits?: { _id: string }[] };

/** Search by the UPC digits; DSLD stores UPCs as printed ("7 48927 02866 9"). */
export function dsldSearchUrl(code: string): string {
  const digits = code.length === 13 && code.startsWith('0') ? code.slice(1) : code;
  return `${DSLD_API_URL}/search-filter?q=${digits}&size=5&status=2`;
}

export function dsldLabelUrl(id: number | string): string {
  return `${DSLD_API_URL}/label/${encodeURIComponent(String(id))}`;
}

/** The public page for a label, for the source link. */
export function dsldLabelPageUrl(id: number): string {
  return `https://dsld.od.nih.gov/label/${id}`;
}

/** True when the label's printed UPC is this barcode. */
export function dsldMatches(code: string, label: DsldLabel): boolean {
  return !!label.upcSku && normalizeBarcode(label.upcSku)?.code === code;
}

function rows(label: DsldLabel): DsldRow[] {
  const out: DsldRow[] = [];
  const walk = (list: DsldRow[] | undefined) => {
    for (const r of list ?? []) {
      out.push(r);
      walk(r.nestedRows);
    }
  };
  walk(label.ingredientRows);
  return out;
}

/** The first serving's amount of a row, converted to `unit` ('g', 'mg' or 'kcal'). */
function amount(label: DsldLabel, test: (row: DsldRow) => boolean, unit: 'g' | 'mg' | 'kcal'): number | null {
  const row = rows(label).find(test);
  const q = row?.quantity?.find((x) => (x.servingSizeOrder ?? 1) === 1) ?? row?.quantity?.[0];
  if (!q || typeof q.quantity !== 'number' || !Number.isFinite(q.quantity)) return null;
  const u = (q.unit ?? '').toLowerCase().replace(/[{}]/g, '').trim(); // older labels write "{Calories}"
  if (unit === 'kcal') return u.startsWith('calorie') || u === 'kcal' ? q.quantity : null;
  const grams = u.startsWith('gram') || u === 'g' ? q.quantity : u === 'mg' ? q.quantity / 1000 : u === 'mcg' ? q.quantity / 1e6 : null;
  if (grams === null) return null;
  // "Less than 1 g" is printed when the amount rounds away; count it as none.
  if (q.operator === '<') return 0;
  return unit === 'g' ? grams : grams * 1000;
}

const named = (...names: string[]) => (row: DsldRow) => names.includes((row.name ?? '').trim().toLowerCase());
const grouped = (...groups: string[]) => (row: DsldRow) => groups.includes((row.ingredientGroup ?? '').trim().toLowerCase());

const byOrder = <T extends { order?: number }>(list: T[] | undefined): T[] => [...(list ?? [])].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

/** "Other ingredients" as a label prints them, a blend with its parts in brackets. */
export function ingredientList(label: DsldLabel): string | null {
  const other = label.otheringredients;
  if (other?.text?.trim()) return other.text.trim();
  const items = byOrder(other?.ingredients)
    .map((i) => {
      const name = i.name?.trim();
      const forms = byOrder(i.forms).map((f) => f.name?.trim()).filter(Boolean);
      return name && forms.length > 0 ? `${name} (${forms.join(', ')})` : name;
    })
    .filter(Boolean);
  return items.length > 0 ? items.join(', ') : null;
}

export type DsldParseOutcome =
  | { kind: 'product'; product: Product }
  | { kind: 'incomplete'; name: string | null; brand: string | null };

export function parseDsldLabel(code: string, label: DsldLabel): DsldParseOutcome {
  const name = tidyName(label.fullName);
  const brand = tidyName(label.brandName);
  const protein = amount(label, (r) => named('protein', 'total protein')(r) || grouped('protein')(r), 'g');
  const kcal = amount(label, named('calories', 'total calories'), 'kcal');
  if (protein === null || kcal === null) return { kind: 'incomplete', name, brand };

  const serving = label.servingSizes?.find((s) => (s.order ?? 1) === 1);
  const servingG = serving && (serving.unit ?? '').toLowerCase().startsWith('gram') ? serving.minQuantity : undefined;
  const form = (label.physicalState?.langualCodeDescription ?? '').toLowerCase();
  const round = (v: number | null, f: (n: number) => number) => (v === null ? null : f(v));

  return {
    kind: 'product',
    product: {
      code,
      name,
      brand,
      category: form === 'bar' ? 'bar' : form === 'powder' ? 'powder' : 'other',
      servingLabel: serving ? [serving.notes?.toLowerCase(), servingG ? `(${servingG} g)` : null].filter(Boolean).join(' ') || null : null,
      proteinG: labelRound.grams(protein),
      kcal: labelRound.kcal(kcal),
      addedSugarG: round(amount(label, named('added sugars', 'includes added sugars'), 'g'), labelRound.grams),
      satFatG: round(amount(label, named('saturated fat'), 'g'), labelRound.fat),
      sodiumMg: round(amount(label, named('sodium'), 'mg'), labelRound.sodium),
      sugarAlcoholG: round(amount(label, named('sugar alcohol', 'sugar alcohols'), 'g'), labelRound.grams),
      ingredients: ingredientList(label),
      source: 'dsld',
    },
  };
}

/**
 * The best label for a barcode among those fetched: matching UPC, complete enough to score,
 * on the market, newest first.
 */
export function pickDsldLabel(code: string, labels: DsldLabel[]): { label: DsldLabel; outcome: DsldParseOutcome } | null {
  const candidates = labels
    .filter((l) => dsldMatches(code, l))
    .map((label) => ({ label, outcome: parseDsldLabel(code, label) }))
    .sort((a, b) => {
      const complete = Number(b.outcome.kind === 'product') - Number(a.outcome.kind === 'product');
      if (complete !== 0) return complete;
      const onMarket = Number(!b.label.offMarket) - Number(!a.label.offMarket);
      if (onMarket !== 0) return onMarket;
      return (b.label.entryDate ?? '').localeCompare(a.label.entryDate ?? '');
    });
  return candidates[0] ?? null;
}
