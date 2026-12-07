import { RULES } from '../__fixtures__/rules';
import { computeSafety, fill, isFullCard, matchable, supplementVerdict, type SafetyCheck } from '../safety';
import type { SafetyCheckId } from '../rules';
import { parseDsldSupplement, type FactRow, type SupplementLabel } from '../supplement';

const S = RULES.safety;

function row(name: string, amount: number | null, unit: string | null = 'mg', extra: Partial<FactRow> = {}): FactRow {
  return { name, group: null, forms: [], amount, unit: amount === null ? null : unit, blend: false, members: [], ...extra };
}

function blend(name: string, amount: number | null, members: FactRow[]): FactRow {
  return row(name, amount, 'mg', { blend: true, members });
}

function label(rows: FactRow[], extra: Partial<SupplementLabel> = {}): SupplementLabel {
  return {
    code: '0012345678905',
    name: 'Test Pre-Workout',
    brand: 'Testbrand',
    servingLabel: '1 scoop (10 g)',
    servingG: 10,
    servingWord: 'scoop',
    rows,
    otherIngredients: null,
    statements: [],
    source: { kind: 'dsld', id: 1, entered: '2025-06-25' },
    ...extra,
  };
}

function check(l: SupplementLabel, id: SafetyCheckId): SafetyCheck {
  const card = computeSafety(l, S);
  if (!card) throw new Error('no card');
  return card.checks.find((c) => c.id === id)!;
}

describe('fill and matchable', () => {
  it('fills known placeholders and leaves unknown ones', () => {
    expect(fill('{a} of {b}, {c}', { a: 2, b: 5 })).toBe('2 of 5, {c}');
  });

  it('matches whole words only', () => {
    expect(matchable('1,3-Dimethylamylamine HCl')).toBe(' 1 3 dimethylamylamine hcl ');
    expect(matchable('Pseudoephedrine').includes(matchable('ephedrine'))).toBe(false);
  });
});

describe('the card', () => {
  it('needs Supplement Facts rows to say anything', () => {
    expect(computeSafety(label([]), S)).toBeNull();
    expect(isFullCard(null)).toBe(false);
  });

  it('runs the five checks in the rules order and counts passes', () => {
    const card = computeSafety(label([row('Caffeine Anhydrous', 150, 'mg', { group: 'Caffeine' })]), S)!;
    expect(card.checks.map((c) => c.id)).toEqual(['certification', 'heavyMetals', 'blend', 'caffeine', 'stimulants']);
    expect(card.passedText).toBe('3 of 5 passed');
    expect(card.labelRef).toBe('DSLD label 1');
    expect(isFullCard(card)).toBe(true);
  });

  it('names a label photo by its date and has no label link', () => {
    const card = computeSafety(label([row('Beta-Alanine', 3200)], { source: { kind: 'label-photo', date: '2026-12-04' } }), S)!;
    expect(card.labelRef).toBe('Label photo, Dec 4, 2026');
    for (const c of card.checks) {
      expect(c.sources.some((s) => s.title === 'NIH DSLD: this label')).toBe(false);
      expect(c.sources.length).toBeGreaterThan(0);
    }
  });
});

describe('testing seal', () => {
  it('passes a printed seal, says it is the brand claim, and links the program search', () => {
    const c = check(label([row('Creatine', 5000)], { statements: [{ text: 'Informed Sport We Test You Trust', seal: true }] }), 'certification');
    expect(c.status).toBe('pass');
    expect(c.summary).toBe('Informed Sport, on the label');
    expect(c.lines[0]).toMatchObject({ title: 'Informed Sport', detail: S.certification.text.sealDetail });
    expect(c.links.map((l) => l.url)).toEqual(['https://sport.wetestyoutrust.com/supplement-search']);
    expect(c.steps?.[1].title).toBe('Search it on Informed Sport');
    expect(c.note).toBe(S.certification.text.passNote);
  });

  it('does not pass "third-party tested" with no program, and quotes the claim', () => {
    const c = check(label([row('Creatine', 5000)], { statements: [{ text: 'Third Party Tested for purity', seal: false }] }), 'certification');
    expect(c.status).toBe('fail');
    expect(c.summary).toBe('Says tested, names no program');
    expect(c.lines[1].title).toBe('“Third Party Tested for purity”');
    expect(c.links.length).toBe(S.certification.searchWhenNone.length);
  });

  it('never uses the word verified', () => {
    expect(JSON.stringify(S.certification).toLowerCase()).not.toContain('verified');
  });
});

describe('heavy metals', () => {
  it('links a brand that publishes batch results, without judging them', () => {
    const c = check(label([row('Whey', 25, 'g')], { brand: 'Momentous' }), 'heavyMetals');
    expect(c.status).toBe('published');
    expect(c.summary).toBe('Momentous publishes results');
    expect(c.links[0].url).toMatch(/^https:\/\/www\.livemomentous\.com\//);
  });

  it('says no public results otherwise, and never implies contamination', () => {
    const c = check(label([row('Whey', 25, 'g')]), 'heavyMetals');
    expect(c.status).toBe('none');
    expect(c.summary).toBe('No public lab results');
    const words = JSON.stringify(S.heavyMetals).toLowerCase();
    for (const banned of ['toxic', 'contaminated', 'times the limit', 'unsafe']) expect(words).not.toContain(banned);
  });
});

describe('proprietary blend', () => {
  it('flags parts with no dose, with the blend total', () => {
    const c = check(label([blend('Pump Matrix', 1500, [row('Citrulline', null), row('Beet root', null), row('Agmatine', 500)])]), 'blend');
    expect(c.status).toBe('caution');
    expect(c.summary).toBe('2 doses hidden in 1,500 mg');
    expect(c.lines.map((l) => [l.title, l.value])).toEqual([
      ['Pump Matrix', '1,500 mg'],
      ['Citrulline', 'Not listed'],
      ['Beet root', 'Not listed'],
    ]);
  });

  it('says "1 dose" and "1 ingredient" for one', () => {
    const c = check(label([blend('Focus Blend', 300, [row('Tyrosine', 200), row('Huperzine A', null)])]), 'blend');
    expect(c.summary).toBe('1 dose hidden in 300 mg');
    expect(c.lines[0].detail).toBe('1 ingredient');
  });

  it('does not flag one ingredient under its own total', () => {
    expect(check(label([blend('ProHydrolase', 200, [row('Protease', null)])]), 'blend').status).toBe('pass');
  });

  it('passes blends that list every dose, and labels with none', () => {
    expect(check(label([blend('Energy Complex', 205, [row('Caffeine', 200), row('Theacrine', 5)])]), 'blend').summary).toBe('Every dose listed');
    expect(check(label([row('Beta-Alanine', 3200)]), 'blend').summary).toBe('No blends on the label');
  });

  it('counts other blends that list every dose, but not the ones that only hold a hiding blend', () => {
    const inner = blend('Antioxidant Blend', 100, [row('Green tea', null), row('Grape seed', null)]);
    const outer = blend('Hydrate', null, [row('Sodium', 200), inner]);
    const dosed = blend('Pump', 6000, [row('Citrulline', 6000)]);
    const c = check(label([outer, dosed]), 'blend');
    expect(c.lines.at(-1)?.title).toBe('1 other blend');
    expect(c.lines[0].detail).toBe('2 ingredients, inside Hydrate');
  });

  it('adds the share of the serving for one blend', () => {
    const c = check(label([blend('Matrix', 100, [row('A', null), row('B', null)])], { servingG: 40 }), 'blend');
    expect(c.why).toContain('Here 2 ingredients share 100 mg, under half a percent of the scoop.');
  });
});

describe('caffeine', () => {
  const caffeine = (mg: number | null) => row('Caffeine Anhydrous', mg, 'mg', { group: 'Caffeine' });

  it('passes under 300 mg with every source dosed', () => {
    const c = check(label([caffeine(200)]), 'caffeine');
    expect([c.status, c.summary]).toEqual(['pass', '200 mg a scoop']);
    expect(c.meter).toEqual({ mg: 200, unknown: 0, passBelowMg: 300, failAtMg: 400 });
  });

  it('is worth a look from 300 to 399 mg, and not passed at 400', () => {
    expect(check(label([caffeine(300)]), 'caffeine').status).toBe('caution');
    expect(check(label([caffeine(399)]), 'caffeine').status).toBe('caution');
    const fail = check(label([caffeine(250), row('Dicaffeine Malate', 150, 'mg', { group: 'Caffeine' })]), 'caffeine');
    expect([fail.status, fail.summary]).toEqual(['fail', '400 mg a scoop']);
  });

  it('counts a plant source with no caffeine amount as unknown', () => {
    const c = check(label([caffeine(200), row('Green Tea Leaf Extract', 100, 'mg', { group: 'Green Tea' })]), 'caffeine');
    expect([c.status, c.summary]).toEqual(['caution', '200 mg, plus 1 with no amount']);
    expect(c.lines.map((l) => l.value)).toEqual(['200 mg', 'No amount']);
    expect(c.why).toContain('One source here has none, so the total is at least 200 mg.');
  });

  it('counts the caffeine inside a plant extract, not the extract', () => {
    const tea = row('Green Tea Extract', 300, 'mg', { group: 'Green Tea', members: [row('Caffeine', 45, 'mg', { group: 'Caffeine' })] });
    const c = check(label([tea]), 'caffeine');
    expect([c.status, c.summary]).toEqual(['pass', '45 mg a scoop']);
  });

  it('reads caffeine compounds by name when DSLD gives no group (label photos)', () => {
    expect(check(label([row('PurCaf Organic Caffeine', 274)]), 'caffeine').meter?.mg).toBe(274);
  });

  it('passes a label with no caffeine source', () => {
    expect(check(label([row('Creatine', 5000)]), 'caffeine').summary).toBe('None on the label');
  });
});

describe('banned stimulants', () => {
  it('fails any dose of a listed ingredient, by its other names too', () => {
    const c = check(label([blend('Focus Matrix', 500, [row('Octodrine', 75)])]), 'stimulants');
    expect([c.status, c.summary]).toEqual(['fail', 'DMHA on the label']);
    expect(c.lines[0]).toMatchObject({ title: 'Octodrine (DMHA)', detail: 'Listed in Focus Matrix', value: '75 mg' });
    expect(c.authority).toContain('DMHA');
    expect(c.sources[0].url).toMatch(/^https:\/\/www\.fda\.gov\//);
  });

  it('counts several', () => {
    const c = check(label([row('1,3-Dimethylamylamine', 75), row('BMPEA', 50)]), 'stimulants');
    expect(c.summary).toBe('2 on the label');
  });

  it('reads other ingredients too', () => {
    expect(check(label([row('Creatine', 5000)], { otherIngredients: 'Citric acid, DMBA, silica' }), 'stimulants').status).toBe('fail');
  });

  it('does not match a longer word that contains a listed name', () => {
    expect(check(label([row('Pseudoephedrine-free formula', 1)]), 'stimulants').status).toBe('pass');
  });
});

describe('verdict', () => {
  it('lets a banned stimulant override the Clean score', () => {
    const card = computeSafety(label([row('DMAA', 50)]), S)!;
    expect(supplementVerdict(card, 95, S)).toBe('Not this one.');
  });

  it('follows the Clean band, with or without a seal', () => {
    const plain = computeSafety(label([row('Creatine', 5000)]), S)!;
    const sealed = computeSafety(label([row('Creatine', 5000)], { statements: [{ text: 'NSF Certified for Sport', seal: true }] }), S)!;
    expect(supplementVerdict(plain, 95, S)).toBe('Clean label. Now prove it.');
    expect(supplementVerdict(sealed, 95, S)).toBe('Clean label. Check your lot.');
    expect(supplementVerdict(plain, 60, S)).toBe(S.verdicts.caution.noSeal);
    expect(supplementVerdict(plain, 20, S)).toBe(S.verdicts.bad.noSeal);
  });
});

describe('parseDsldSupplement', () => {
  it('keeps seals apart from prose, drops the FDA disclaimer and reads the entry date', () => {
    const parsed = parseDsldSupplement('0012345678905', {
      id: 7,
      fullName: 'PRE SHIFT',
      brandName: 'Ridgeline',
      servingSizes: [{ order: 1, minQuantity: 10, unit: 'Gram(s)', notes: '1 Scoop' }],
      ingredientRows: [
        { name: 'Energy Blend', category: 'blend', quantity: [{ quantity: 300, unit: 'mg' }], forms: [{ name: 'Guarana' }, { name: 'Yerba Mate' }] },
      ],
      statements: [
        { type: 'Seals/Symbols', notes: 'NSF Certified for Sport' },
        { type: 'FDA Disclaimer Statement', notes: 'These statements have not been evaluated' },
        { type: 'General Statements: All Other Content', notes: 'Line one\nLine two' },
      ],
      events: [{ type: 'Date entered into DSLD', date: '2025-06-25' }],
    });
    expect(parsed.statements).toEqual([
      { text: 'NSF Certified for Sport', seal: true },
      { text: 'Line one', seal: false },
      { text: 'Line two', seal: false },
    ]);
    expect(parsed.source).toEqual({ kind: 'dsld', id: 7, entered: '2025-06-25' });
    expect(parsed.servingWord).toBe('scoop');
    expect(parsed.servingG).toBe(10);
    // A blend that lists its parts only as forms gives none of their amounts.
    expect(parsed.rows[0].members.map((m) => [m.name, m.amount])).toEqual([
      ['Guarana', null],
      ['Yerba Mate', null],
    ]);
  });
});
