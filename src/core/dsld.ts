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
import { tidyName } from './names';

export const DSLD_API_URL = 'https://api.ods.od.nih.gov/dsld/v9';

export type DsldQuantity = {
  servingSizeOrder?: number;
  /** The serving this amount is for, such as 15.425 (grams); a panel with two columns gives two. */
  servingSizeQuantity?: number;
  servingSizeUnit?: string;
  quantity?: number | null;
  unit?: string;
  operator?: string;
};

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
  servingSizes?: { order?: number; minQuantity?: number; maxQuantity?: number; unit?: string; notes?: string }[];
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

const isGrams = (unit: string | undefined) => (unit ?? '').toLowerCase().startsWith('gram');

/**
 * One serving as the panel prints it. DSLD's serving size is the range the directions allow
 * ("1/2-2 scoops" is 7.71 to 30.85 g), while each row has an amount for every column the
 * panel prints ("1 Scoop (15.425g)" and "2 Scoops (30.85g)"). One serving is the smallest
 * column printed; a label without columns falls back to the smallest serving allowed.
 */
export type DsldServing = { label: string | null; grams: number | null; column: number | null };

export function dsldServing(label: DsldLabel): DsldServing {
  const serving = label.servingSizes?.find((s) => (s.order ?? 1) === 1);
  const columns = rows(label).flatMap((r) =>
    (r.quantity ?? [])
      .filter((q) => (q.servingSizeOrder ?? 1) === 1 && typeof q.servingSizeQuantity === 'number' && q.servingSizeQuantity > 0)
      .map((q) => ({ size: q.servingSizeQuantity as number, grams: isGrams(q.servingSizeUnit) })),
  );
  const column = columns.length > 0 ? columns.reduce((a, b) => (b.size < a.size ? b : a)) : null;
  const fallback = serving && isGrams(serving.unit) && serving.minQuantity ? serving.minQuantity : null;
  const raw = column ? (column.grams ? column.size : null) : fallback;
  const grams = raw === null ? null : labelRound.serving(raw);
  const notes = serving?.notes?.toLowerCase().trim() || null;
  // "1 scoop (21.5 g)" already says its weight.
  const weight = grams !== null && !(notes ?? '').includes(String(grams)) ? `(${grams} g)` : null;
  return { label: [notes, weight].filter(Boolean).join(' ') || null, grams, column: column?.size ?? null };
}

/** A row's amount for one serving: the serving's column, or the first one listed. */
export function dsldQuantity(row: DsldRow | undefined, column: number | null): DsldQuantity | undefined {
  const first = row?.quantity?.filter((x) => (x.servingSizeOrder ?? 1) === 1) ?? [];
  return first.find((x) => column !== null && x.servingSizeQuantity === column) ?? first[0] ?? row?.quantity?.[0];
}

/** One serving's amount of a row, converted to `unit` ('g', 'mg' or 'kcal'). */
function amount(label: DsldLabel, test: (row: DsldRow) => boolean, unit: 'g' | 'mg' | 'kcal'): number | null {
  const row = rows(label).find(test);
  const q = dsldQuantity(row, dsldServing(label).column);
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

/**
 * The protein sources a supplement facts panel lists as its own rows ("Whey Protein Isolate"),
 * which newer labels keep out of "other ingredients". Each with its printed forms, and without
 * the "Protein" total row.
 */
function factsProteinSources(label: DsldLabel): string[] {
  return rows(label)
    .filter((r) => (r.category ?? '').toLowerCase() === 'protein' && !named('protein', 'total protein')(r) && r.name?.trim())
    .map((r) => {
      const forms = byOrder(r.forms).map((f) => f.name?.trim()).filter(Boolean);
      return forms.length > 0 ? `${r.name!.trim()} (${forms.join(', ')})` : r.name!.trim();
    });
}

/**
 * A food's whole ingredient list from a supplement label: the protein sources the facts panel
 * lists, then "other ingredients". Without the first part a whey powder whose panel lists
 * "Whey Protein Isolate" would read as having no protein source at all.
 */
export function foodIngredients(label: DsldLabel): string | null {
  const other = ingredientList(label);
  const seen = (other ?? '').toLowerCase();
  const sources = factsProteinSources(label).filter((s) => !seen.includes(s.toLowerCase()));
  const all = [...sources, ...(other ? [other] : [])];
  return all.length > 0 ? all.join(', ') : null;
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

  const serving = dsldServing(label);
  const form = (label.physicalState?.langualCodeDescription ?? '').toLowerCase();
  const round = (v: number | null, f: (n: number) => number) => (v === null ? null : f(v));
  const g = serving.grams;
  const per100 = (v: number | null) => (v === null || g === null || g <= 0 ? null : (v * 100) / g);
  const satFat = amount(label, named('saturated fat'), 'g');
  const sodium = amount(label, named('sodium'), 'mg');

  return {
    kind: 'product',
    product: {
      code,
      name,
      brand,
      category: form === 'bar' ? 'bar' : form === 'powder' ? 'powder' : 'other',
      servingLabel: serving.label,
      proteinG: labelRound.grams(protein),
      kcal: labelRound.kcal(kcal),
      addedSugarG: round(amount(label, named('added sugars', 'includes added sugars'), 'g'), labelRound.grams),
      satFatG: round(satFat, labelRound.fat),
      sodiumMg: round(sodium, labelRound.sodium),
      sugarAlcoholG: round(amount(label, named('sugar alcohol', 'sugar alcohols'), 'g'), labelRound.grams),
      ingredients: foodIngredients(label),
      source: 'dsld',
      servingG: g,
      // A Supplement Facts label is per serving; per 100 g needs the serving's weight.
      per100g:
        g === null
          ? null
          : {
              kcal: per100(kcal),
              sugarsG: per100(amount(label, named('total sugars', 'sugars', 'sugar'), 'g')),
              satFatG: per100(satFat),
              fatG: per100(amount(label, named('total fat', 'fat'), 'g')),
              carbsG: per100(amount(label, named('total carbohydrate', 'total carbohydrates', 'carbohydrate', 'carbohydrates'), 'g')),
              sodiumMg: per100(sodium),
              fiberG: per100(amount(label, named('dietary fiber', 'total dietary fiber', 'fiber'), 'g')),
              proteinG: per100(protein),
            },
      kind: /liquid/.test(form) ? 'beverage' : 'food',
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
