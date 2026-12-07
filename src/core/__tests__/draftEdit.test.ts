import type { LabelDraft } from '../labelDraft';
import { addCaffeine, amountText, listsNoCaffeine, parseAmount, servingGrams, setRowAmount, setServing, setText, unsureNote } from '../draftEdit';

const DRAFT: LabelDraft = {
  name: 'Northfield Daily Whey',
  brand: 'Northfield',
  servingLabel: '1 scoop (32 g)',
  servingG: 32,
  rows: [
    { name: 'Calories', amount: 120, unit: 'kcal', blend: false, members: [] },
    { name: 'Protein', amount: 25, unit: 'g', blend: false, members: [] },
  ],
  otherIngredients: 'Whey protein isolate',
  statements: [],
  unsure: [{ field: 'rows.1.amount', note: 'Hard to read. 25 or 23?' }],
};

describe('parseAmount', () => {
  it.each([
    ['23 g', 'g', { amount: 23, unit: 'g' }],
    ['23g', 'g', { amount: 23, unit: 'g' }],
    ['23', 'g', { amount: 23, unit: 'g' }],
    ['1,200 MG', 'g', { amount: 1200, unit: 'mg' }],
    ['0.5 mcg', null, { amount: 0.5, unit: 'mcg' }],
    ['', 'g', { amount: null, unit: null }],
    ['None', 'mg', { amount: null, unit: null }],
  ])('reads %p', (text, unit, want) => {
    expect(parseAmount(text, unit)).toEqual(want);
  });

  it('refuses text that is not an amount', () => {
    expect(parseAmount('lots', 'g')).toBeNull();
    expect(parseAmount('25 bananas', 'g')).toBeNull();
  });
});

describe('edits', () => {
  it('fixes an amount and clears the doubt about it', () => {
    expect(unsureNote(DRAFT, 'rows.1.amount')).toBe('Hard to read. 25 or 23?');
    const next = setRowAmount(DRAFT, 1, { amount: 23, unit: 'g' });
    expect(next.rows[1]).toMatchObject({ amount: 23, unit: 'g' });
    expect(next.unsure).toEqual([]);
    expect(DRAFT.rows[1].amount).toBe(25);
  });

  it('reads the serving weight from the serving text', () => {
    expect(setServing(DRAFT, '2 scoops (64 g)')).toMatchObject({ servingLabel: '2 scoops (64 g)', servingG: 64 });
    expect(servingGrams('1 capsule')).toBeNull();
  });

  it('tidies typed text and turns an empty field into null', () => {
    expect(setText(DRAFT, 'name', '  Daily   Whey ').name).toBe('Daily Whey');
    expect(setText(DRAFT, 'otherIngredients', ' ').otherIngredients).toBeNull();
  });

  it('confirms or adds caffeine', () => {
    expect(listsNoCaffeine(DRAFT)).toBe(true);
    const added = addCaffeine(DRAFT, { amount: 150, unit: null });
    expect(added.rows[2]).toEqual({ name: 'Caffeine', amount: 150, unit: 'mg', blend: false, members: [] });
    expect(listsNoCaffeine(added)).toBe(false);
    expect(addCaffeine(DRAFT, { amount: null, unit: null })).toBe(DRAFT);
  });

  it('writes amounts as the label does', () => {
    expect(amountText({ amount: 120, unit: 'kcal' })).toBe('120');
    expect(amountText({ amount: 25, unit: 'g' })).toBe('25 g');
    expect(amountText({ amount: null, unit: null })).toBe('None listed');
  });
});
