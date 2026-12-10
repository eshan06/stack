import catalogJson from '../../../catalog/catalog.json';
import { RULES } from '../__fixtures__/rules';
import {
  catalogProduct,
  daysSince,
  isNewerCatalog,
  parseCatalog,
  priceAge,
  pricePerServing,
  staleEntries,
  storeDomain,
  storeLink,
  type Catalog,
  type CatalogEntry,
  type FoodEntry,
  type FoodLabel,
} from '../catalog';

import { cleanTrack, computeClean } from '../clean';
import { computeGains, isUnscorable } from '../gains';

const TODAY = new Date(2026, 11, 7);

function shipped(): Catalog {
  const parsed = parseCatalog(catalogJson);
  if (!parsed.ok) throw new Error(`catalog/catalog.json is invalid:\n${parsed.errors.join('\n')}`);
  return parsed.catalog;
}

/** A deep copy of the shipped catalog to break one thing in. */
const copy = (): Catalog => JSON.parse(JSON.stringify(catalogJson)) as Catalog;

describe('the shipped catalog', () => {
  const catalog = shipped();
  const count = (pred: (e: CatalogEntry) => boolean) => catalog.products.filter(pred).length;

  it('holds the approved 100: 34 bars, 36 powders, 14 shakes and 16 pre-workouts', () => {
    expect(catalog.products).toHaveLength(100);
    expect(count((e) => e.category === 'bar')).toBe(34);
    expect(count((e) => e.category === 'powder')).toBe(36);
    expect(count((e) => e.category === 'shake')).toBe(14);
    expect(count((e) => e.category === 'preworkout')).toBe(16);
  });

  it('keeps powders mostly dairy, as the plan has them: 22 dairy, 12 plant, 2 other', () => {
    const powders = (form: string) => count((e) => e.category === 'powder' && e.proteinForm === form);
    expect([powders('dairy'), powders('plant'), powders('other')]).toEqual([22, 12, 2]);
  });

  it('scores every food under the shipped rules, with per-100 g values for each everyday food', () => {
    const foods = catalog.products.filter((e) => e.category !== 'preworkout');
    const everyday = foods.filter((e) => cleanTrack(e.label as FoodLabel, RULES.clean) === 'everyday');
    expect(everyday.map((e) => e.code)).toEqual(['0855569110925', '0855569110680']);
    for (const e of everyday) expect((e.label as FoodLabel).per100g).toBeTruthy();
    for (const e of foods) {
      const product = catalogProduct(e as FoodEntry);
      expect([e.code, isUnscorable(computeClean(product, RULES.clean)), isUnscorable(computeGains(product, RULES.gains))]).toEqual([e.code, false, false]);
    }
  });

  it('never links to Amazon and starts every link plain: no program approved, no tracking template', () => {
    for (const e of catalog.products) {
      expect(storeDomain(e.store.url)).not.toMatch(/amazon|amzn/);
      expect(e.affiliate.enabled).toBe(false);
      expect(storeLink(e, catalog.programs)).toEqual({ url: e.store.url, paid: false });
    }
    for (const p of catalog.programs) expect([p.approved, p.template]).toEqual([false, null]);
  });

  it('records a price with its store, pack and the day it was checked, for every product', () => {
    for (const e of catalog.products) {
      expect(e.price.checked).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(daysSince(e.price.checked, new Date(e.price.checked.replace(/-/g, '/')))).toBe(0);
      expect(e.store.name.length).toBeGreaterThan(0);
      expect(e.price.pack.length).toBeGreaterThan(0);
      expect(pricePerServing(e.price)).toBeGreaterThan(0);
    }
  });
});

describe('parseCatalog', () => {
  it('refuses an Amazon store link', () => {
    const c = copy();
    c.products[0].store.url = 'https://www.amazon.com/dp/B000000000';
    const parsed = parseCatalog(c);
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.errors.join('\n')).toContain('Amazon is never a store');
  });

  it.each(['https://a.co/d/abc', 'https://www.amzn.eu/d/abc', 'https://amzn.asia/d/abc', 'https://x@amazon.com/dp/B0', 'https://x@example.com/bar'])(
    'refuses the store link %s',
    (url) => {
      const c = copy();
      c.products[0].store.url = url;
      expect(parseCatalog(c).ok).toBe(false);
    },
  );

  it.each(['https://www.amazon.com/?u={url}', 'https://amzn.to/?u={url}', 'https://a.co/?u={url}', 'https://x@partner.example/?u={url}'])(
    'refuses the program template %s',
    (template) => {
      const c = copy();
      c.programs[0].template = template;
      expect(parseCatalog(c).ok).toBe(false);
    },
  );

  it('accepts a plain https program template', () => {
    const c = copy();
    c.programs[0].template = 'https://partner.example/go?u={url}';
    expect(parseCatalog(c).ok).toBe(true);
  });

  it('refuses a link that is not https', () => {
    const c = copy();
    c.products[0].store.url = 'http://example.com/bar';
    expect(parseCatalog(c).ok).toBe(false);
  });

  it('refuses a barcode that is not the canonical code a scan gives, so a scan always finds its entry', () => {
    const c = copy();
    expect(c.products[0].code).toMatch(/^0\d{12}$/);
    for (const code of [c.products[0].code.slice(1), '0888849000648', '12345']) {
      c.products[0].code = code;
      const parsed = parseCatalog(c);
      expect(parsed.ok).toBe(false);
      if (!parsed.ok) expect(parsed.errors.join('\n')).toContain('expected a canonical barcode');
    }
  });

  it('refuses two entries with one barcode', () => {
    const c = copy();
    c.products[1].code = c.products[0].code;
    const parsed = parseCatalog(c);
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.errors.join('\n')).toContain('duplicate barcodes');
  });

  it('refuses an affiliate link with no program, and a program it does not know', () => {
    const noProgram = copy();
    noProgram.products[0].affiliate = { enabled: true, program: null };
    expect(parseCatalog(noProgram).ok).toBe(false);
    const unknown = copy();
    unknown.products[0].affiliate = { enabled: false, program: 'nowhere' };
    expect(parseCatalog(unknown).ok).toBe(false);
  });

  it('refuses an approved program without a template, and a template without {url}', () => {
    const approved = copy();
    approved.programs[0] = { ...approved.programs[0], approved: true, template: null };
    expect(parseCatalog(approved).ok).toBe(false);
    const template = copy();
    template.programs[0] = { ...template.programs[0], template: 'https://partner.example/track' };
    expect(parseCatalog(template).ok).toBe(false);
  });

  it('refuses a pre-workout with a protein form or a USDA label', () => {
    const c = copy();
    const i = c.products.findIndex((e) => e.category === 'preworkout');
    (c.products[i] as { proteinForm: unknown }).proteinForm = 'dairy';
    c.products[i].source = { kind: 'usda', fdcId: 1 };
    const parsed = parseCatalog(c);
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.errors.join('\n')).toMatch(/no protein form[\s\S]*comes from DSLD/);
  });

  it('refuses a food label missing added sugars, saturated fat, sodium or ingredients: a gap could only flatter its score', () => {
    for (const key of ['addedSugarG', 'satFatG', 'sodiumMg', 'ingredients'] as const) {
      const c = copy();
      const i = c.products.findIndex((e) => e.category === 'bar');
      (c.products[i].label as Record<string, unknown>)[key] = null;
      const parsed = parseCatalog(c);
      expect([key, parsed.ok]).toEqual([key, false]);
    }
    const noSugarAlcohols = copy();
    (noSugarAlcohols.products.find((e) => e.category === 'bar')!.label as Record<string, unknown>).sugarAlcoholG = null;
    expect(parseCatalog(noSugarAlcohols).ok).toBe(true);
  });

  it('checks per-100 g values when a food label has them: an everyday food needs its four lines', () => {
    const withPer100 = (change: (label: Record<string, unknown> & { per100g: Record<string, unknown> }) => void) => {
      const c = copy();
      const label = c.products.find((e) => (e.label as FoodLabel | null)?.per100g)!.label as Record<string, unknown> & { per100g: Record<string, unknown> };
      change(label);
      const parsed = parseCatalog(c);
      return parsed.ok ? 'ok' : parsed.errors.join('\n');
    };
    expect(withPer100(() => {})).toBe('ok');
    expect(withPer100((l) => (l.per100g.fiberG = null))).toBe('ok');
    for (const key of ['kcal', 'sugarsG', 'satFatG', 'sodiumMg']) {
      expect(withPer100((l) => (l.per100g[key] = null))).toContain(`.per100g.${key}`);
    }
    expect(withPer100((l) => (l.per100g.kcal = 1200))).toContain('.per100g.kcal');
    expect(withPer100((l) => (l.kind = 'snack'))).toContain('.kind');
    expect(withPer100((l) => delete l.servingG)).toContain('.servingG');
  });

  it('refuses a drop limit that is not after the old limit, and a partial servings count', () => {
    const rules = copy();
    rules.rules.dropAfterDays = rules.rules.oldAfterDays;
    expect(parseCatalog(rules).ok).toBe(false);
    const servings = copy();
    servings.products[0].price.servings = 9.5;
    expect(parseCatalog(servings).ok).toBe(false);
  });

  it('is newer only with a higher version', () => {
    expect(isNewerCatalog({ version: 2 }, { version: 1 })).toBe(true);
    expect(isNewerCatalog({ version: 1 }, { version: 1 })).toBe(false);
  });
});

describe('price age', () => {
  const rules = shipped().rules;
  const checked = (days: number) => {
    const d = new Date(2026, 11, 7 - days);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };

  it('is fresh up to 30 days, old up to 60, then dropped from the swaps', () => {
    expect(priceAge({ checked: checked(0) }, rules, TODAY)).toBe('fresh');
    expect(priceAge({ checked: checked(30) }, rules, TODAY)).toBe('fresh');
    expect(priceAge({ checked: checked(31) }, rules, TODAY)).toBe('old');
    expect(priceAge({ checked: checked(60) }, rules, TODAY)).toBe('old');
    expect(priceAge({ checked: checked(61) }, rules, TODAY)).toBe('dropped');
  });

  it('lists prices older than 7 days for the weekly re-check, oldest first', () => {
    const c = copy();
    c.products[0].price.checked = checked(8);
    c.products[1].price.checked = checked(20);
    c.products[2].price.checked = checked(7);
    for (const e of c.products.slice(3)) e.price.checked = checked(0);
    expect(staleEntries(c, TODAY).map((x) => [x.entry.code, x.days])).toEqual([
      [c.products[1].code, 20],
      [c.products[0].code, 8],
    ]);
  });
});

describe('storeLink', () => {
  const entry = { store: { name: 'iHerb', url: 'https://www.iherb.com/pr/bar/1' }, affiliate: { enabled: true, program: 'iherb' } };

  it('stays the plain store page until the program approves the app', () => {
    const programs = [{ id: 'iherb', name: 'iHerb', approved: false, template: null }];
    expect(storeLink(entry, programs)).toEqual({ url: entry.store.url, paid: false });
  });

  it('becomes a paid link through the template once approved', () => {
    const programs = [{ id: 'iherb', name: 'iHerb', approved: true, template: 'https://partner.example/t?to={url}' }];
    expect(storeLink(entry, programs)).toEqual({
      url: `https://partner.example/t?to=${encodeURIComponent(entry.store.url)}`,
      paid: true,
    });
  });

  it('stays plain when the entry itself is off, even with an approved program', () => {
    const programs = [{ id: 'iherb', name: 'iHerb', approved: true, template: 'https://partner.example/t?to={url}' }];
    expect(storeLink({ ...entry, affiliate: { enabled: false, program: 'iherb' } }, programs).paid).toBe(false);
  });
});
