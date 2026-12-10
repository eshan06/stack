/**
 * The params scan passes to the not-found screen for a record Clean cannot score: what is
 * missing, and the food kind, so the screen names the values per 100 g or per 100 mL.
 */
import { per100 } from '../../../ui/copy';
import { missingParam, readKind, readMissing } from '../missing';

describe('the missing param', () => {
  it('round-trips the values an everyday record lacks', () => {
    expect(missingParam(['sugarsG'])).toBe('sugarsG');
    expect(readMissing(missingParam(['kcal', 'sodiumMg']))).toEqual(['kcal', 'sodiumMg']);
  });

  it('reads "label", nothing or only unknown keys as the whole label', () => {
    expect(readMissing(missingParam('label'))).toBe('label');
    expect(readMissing(undefined)).toBe('label');
    expect(readMissing('fiberG,protein')).toBe('label');
  });

  it('drops unknown keys and keeps the known ones', () => {
    expect(readMissing('satFatG,fiberG')).toEqual(['satFatG']);
  });
});

describe('the kind param', () => {
  it('keeps a known kind, so a drink reads per 100 mL', () => {
    expect(readKind('beverage')).toBe('beverage');
    expect(per100(readKind('beverage'))).toBe('per 100 mL');
    expect(readKind('cheese')).toBe('cheese');
  });

  it('falls back to food, as Clean does, when the kind is absent or unknown', () => {
    expect(readKind(undefined)).toBe('food');
    expect(readKind('soup')).toBe('food');
    expect(per100(readKind(undefined))).toBe('per 100 g');
  });
});
