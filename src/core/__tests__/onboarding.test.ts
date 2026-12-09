import {
  BAR_STEPS,
  barFill,
  BLOCKERS,
  isBlocker,
  isKind,
  isWorkouts,
  kindOf,
  ONBOARDING_STEPS,
  scanModeFor,
  showStartList,
  startList,
  trainingDaysAYear,
  WORKOUTS,
} from '../onboarding';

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

describe('onboarding v2 answers and steps', () => {
  it('knows how often they train, and the training days a year each answer means', () => {
    expect(WORKOUTS).toEqual(['low', 'mid', 'high']);
    expect(WORKOUTS.map(trainingDaysAYear)).toEqual([104, 208, 312]);
    expect([isWorkouts('mid'), isWorkouts('daily'), isWorkouts(null)]).toEqual([true, false, false]);
  });

  it('knows what can stop them', () => {
    expect(BLOCKERS).toEqual(['labels', 'compare', 'price', 'trust', 'time']);
    expect([isBlocker('price'), isBlocker('money'), isBlocker(3)]).toEqual([true, false, false]);
  });

  it('fills the step bar a tenth more on each of the ten screens that have it', () => {
    expect(BAR_STEPS).toEqual(['scan', 'workouts', 'goal', 'long-term', 'stopping', 'versus', 'take', 'potential', 'plan', 'result']);
    expect(BAR_STEPS.map(barFill)).toEqual([0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1]);
    // Welcome and Building have no step bar.
    expect([barFill('welcome'), barFill('building')]).toEqual([0, 0]);
    expect(ONBOARDING_STEPS).toHaveLength(12);
  });
});
