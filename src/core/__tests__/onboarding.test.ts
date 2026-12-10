import {
  BAR_STEPS,
  barFill,
  BLOCKERS,
  GENDERS,
  isBlocker,
  isGender,
  isKind,
  isWeeklyTarget,
  isWhy,
  isWorkouts,
  kindOf,
  ONBOARDING_STEPS,
  scanModeFor,
  showStartList,
  startList,
  trainingDaysAYear,
  WEEKLY_TARGETS,
  WHYS,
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

  it('knows the weekly targets for labels, a number or every label', () => {
    expect(WEEKLY_TARGETS).toEqual([3, 5, 10, 'all']);
    expect([isWeeklyTarget(5), isWeeklyTarget('all'), isWeeklyTarget(4), isWeeklyTarget('5'), isWeeklyTarget(null)]).toEqual([true, true, false, false, false]);
  });

  it('knows the genders, with prefer not to say, and the reasons why', () => {
    expect(GENDERS).toEqual(['male', 'female', 'unsaid']);
    expect([isGender('female'), isGender('other'), isGender(null)]).toEqual([true, false, false]);
    expect(WHYS).toEqual(['confident', 'event', 'health', 'perform', 'other']);
    expect([isWhy('event'), isWhy('fun'), isWhy(2)]).toEqual([true, false, false]);
  });

  it('asks in the approved onboarding v3 order: the gender first, the why right after the goal, and Save your progress last', () => {
    expect(ONBOARDING_STEPS).toEqual(['welcome', 'gender', 'scan', 'workouts', 'weekly', 'stopping', 'take', 'goal', 'why', 'long-term', 'building', 'plan', 'result', 'save']);
  });

  it('fills the step bar an equal share more on each of the twelve screens that have it', () => {
    expect(BAR_STEPS).toEqual(['gender', 'scan', 'workouts', 'weekly', 'stopping', 'take', 'goal', 'why', 'long-term', 'plan', 'result', 'save']);
    expect(BAR_STEPS.map((s) => Math.round(barFill(s) * 12 * 1000) / 1000)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    // The result stops just short of full, since Save your progress follows it.
    expect(barFill('result')).toBeCloseTo(11 / 12);
    expect(barFill('save')).toBe(1);
    // Welcome and Building have no step bar.
    expect([barFill('welcome'), barFill('building')]).toEqual([0, 0]);
  });
});
