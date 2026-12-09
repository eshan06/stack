import { isKind, kindOf, scanModeFor, showStartList, startList } from '../onboarding';

const rules = { preworkoutTerms: ['caffeine', 'beta-alanine', 'citrulline'] };
const row = (name: string) => ({ name, forms: [], members: [] });

describe('onboarding answers', () => {
  it('knows its kinds', () => {
    expect(isKind('powder')).toBe(true);
    expect(isKind('creatine')).toBe(false);
    expect(isKind(3)).toBe(false);
  });

  it('scans food kinds as food and the rest as supplements', () => {
    expect(scanModeFor('bar')).toBe('food');
    expect(scanModeFor('shake')).toBe('food');
    expect(scanModeFor('preworkout')).toBe('supplement');
    expect(scanModeFor('other')).toBe('supplement');
  });

  it('sorts a stack product into a kind', () => {
    expect(kindOf({ mode: 'food', data: { category: 'bar', name: 'Bar', servingLabel: '1 bar' } }, rules)).toBe('bar');
    expect(kindOf({ mode: 'food', data: { category: 'other', name: 'Protein Shake', servingLabel: '1 bottle' } }, rules)).toBe('shake');
    expect(kindOf({ mode: 'food', data: { category: 'other', name: 'Granola', servingLabel: '1/2 cup' } }, rules)).toBeNull();
    const pre = { rows: [row('Caffeine'), row('Beta-Alanine')] };
    const creatine = { rows: [row('Creatine Monohydrate')] };
    expect(kindOf({ mode: 'supplement', data: pre as never }, rules)).toBe('preworkout');
    expect(kindOf({ mode: 'supplement', data: creatine as never }, rules)).toBe('other');
  });

  it('lists the picked kinds in question order, ticking those in the stack', () => {
    const list = startList(['shake', 'powder', 'bar'], new Set(['bar']));
    expect(list).toEqual([
      { kind: 'powder', done: false },
      { kind: 'bar', done: true },
      { kind: 'shake', done: false },
    ]);
    expect(showStartList(list)).toBe(true);
  });

  it('hides the list once every kind is in, or when nothing was picked', () => {
    expect(showStartList(startList(['bar'], new Set(['bar'])))).toBe(false);
    expect(showStartList(startList([], new Set()))).toBe(false);
  });
});
