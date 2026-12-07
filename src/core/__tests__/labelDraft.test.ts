import { RULES } from '../__fixtures__/rules';
import { DRAFT_JSON_SCHEMA, draftToLabel, parseDraft, type LabelDraft } from '../labelDraft';
import { computeSafety } from '../safety';

const DRAFT: LabelDraft = {
  name: '  Pre   Shift ',
  brand: 'Ridgeline',
  servingLabel: '1 scoop (10 g)',
  servingG: 10,
  rows: [
    { name: 'Caffeine Anhydrous', amount: 200, unit: 'mg', blend: false, members: [] },
    { name: 'Focus Matrix', amount: 500, unit: 'mg', blend: true, members: [{ name: 'Octodrine', amount: 75, unit: 'MG' }, { name: 'Huperzine A', amount: null, unit: 'mcg' }] },
  ],
  otherIngredients: '',
  statements: ['NSF Certified for Sport', ''],
  unsure: [],
};

describe('parseDraft', () => {
  it('tidies spaces, turns empty text into null and drops empty lines', () => {
    const r = parseDraft(DRAFT);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.draft.name).toBe('Pre Shift');
    expect(r.draft.otherIngredients).toBeNull();
    expect(r.draft.statements).toEqual(['NSF Certified for Sport']);
    // A member with no amount keeps no unit.
    expect(r.draft.rows[1].members[1]).toEqual({ name: 'Huperzine A', amount: null, unit: null });
  });

  it.each([
    ['name', { ...DRAFT, name: 3 }],
    ['servingG', { ...DRAFT, servingG: -1 }],
    ['rows', { ...DRAFT, rows: [{ name: '', amount: 1, unit: 'mg', blend: false, members: [] }] }],
    ['rows', { ...DRAFT, rows: [{ name: 'A', amount: 1, unit: 'mg', members: [] }] }],
    ['rows', { ...DRAFT, rows: Array.from({ length: 81 }, () => DRAFT.rows[0]) }],
    ['statements', { ...DRAFT, statements: [1] }],
    ['unsure', { ...DRAFT, unsure: [{ field: 'x' }] }],
    ['name', { ...DRAFT, name: 'x'.repeat(161) }],
  ])('refuses a bad %s', (error, value) => {
    expect(parseDraft(value)).toEqual({ ok: false, error });
  });

  it('matches the schema the model is held to: every field required, nothing extra', () => {
    expect([...DRAFT_JSON_SCHEMA.required].sort()).toEqual(Object.keys(DRAFT).sort());
    expect(DRAFT_JSON_SCHEMA.additionalProperties).toBe(false);
  });
});

describe('draftToLabel', () => {
  it('becomes a label photo the safety checks read, with seals counted as the brand words', () => {
    const r = parseDraft(DRAFT);
    if (!r.ok) throw new Error(r.error);
    const label = draftToLabel('0841234500665', r.draft, '2026-12-04');
    expect(label.source).toEqual({ kind: 'label-photo', date: '2026-12-04' });
    expect(label.servingWord).toBe('scoop');
    expect(label.rows[1].members[0]).toMatchObject({ name: 'Octodrine', amount: 75, unit: 'mg' });
    expect(label.statements).toEqual([{ text: 'NSF Certified for Sport', seal: false }]);

    const card = computeSafety(label, RULES.safety)!;
    const by = Object.fromEntries(card.checks.map((c) => [c.id, c.status]));
    expect(by).toEqual({ certification: 'pass', heavyMetals: 'none', blend: 'caution', caffeine: 'pass', stimulants: 'fail' });
    expect(card.checks[0].lines[0].detail).toBe(RULES.safety.certification.text.claimDetail);
  });
});

describe('parseDraft with a blend printed as one paragraph', () => {
  // From the Pre-Kaged label photo: the model returned the SPECTRA blend's parts as one name.
  const paragraph = `Coffee fruit extract (Coffea arabica) (whole fruit), green tea extract (leaf), broccoli sprout concentrate (sprout), onion extract (bulb), apple extract (fruit), acerola extract (fruit), camu camu concentrate (fruit), quercetin (Sophora japonica) (flower), tomato concentrate (fruit), DMHA, garlic`;
  const draft = {
    ...DRAFT,
    rows: [DRAFT.rows[0], { name: 'SPECTRA Total ORAC Blend', amount: 100, unit: 'mg', blend: true, members: [{ name: paragraph, amount: null, unit: null }] }],
    unsure: [],
  };

  it('keeps every part, one per item, and asks the person to check the row', () => {
    const r = parseDraft(draft);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const names = r.draft.rows[1].members.map((m) => m.name);
    expect(names).toHaveLength(11);
    expect(names[0]).toBe('Coffee fruit extract (Coffea arabica) (whole fruit)');
    expect(names).toContain('DMHA');
    expect(r.draft.unsure).toEqual([{ field: 'rows.1.amount', note: 'A long list of parts. Check it against the label.' }]);
  });

  it('still finds a banned stimulant hidden in the paragraph', () => {
    const r = parseDraft(draft);
    if (!r.ok) throw new Error(r.error);
    const card = computeSafety(draftToLabel('0841234500665', r.draft, '2026-12-06'), RULES.safety);
    expect(card?.checks.find((c) => c.id === 'stimulants')?.status).toBe('fail');
  });

  it('refuses a long name that has an amount, which is not a list', () => {
    const one = { ...draft, rows: [{ ...draft.rows[1], members: [{ name: paragraph, amount: 5, unit: 'mg' }] }] };
    expect(parseDraft(one)).toEqual({ ok: false, error: 'rows' });
  });
});

it('wraps an item that lost its commas between words, keeping every word', () => {
  const garbled = `${'quercetn concentrete Mut '.repeat(9)}DMHA turmenic extact`;
  const r = parseDraft({
    ...DRAFT,
    rows: [{ name: 'ORAC Blend', amount: 100, unit: 'mg', blend: true, members: [{ name: `green tea, ${garbled}`, amount: null, unit: null }] }],
  });
  expect(r.ok).toBe(true);
  if (!r.ok) return;
  const names = r.draft.rows[0].members.map((m) => m.name);
  expect(names[0]).toBe('green tea');
  expect(names.every((n) => n.length <= 160)).toBe(true);
  expect(names.slice(1).join(' ')).toBe(garbled.trim());
});
