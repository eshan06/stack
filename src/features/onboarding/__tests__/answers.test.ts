import type { Estimate } from '../../../core/estimate';
import { buildingRows, planRows, resultText, targetDate, type Answers } from '../answers';

jest.mock('../../../ui/components', () => ({ TintIcon: () => null }));

// Monday, Dec 14, 2026: the boards' today.
const TODAY = new Date(2026, 11, 14);
const BOARD: Answers = { workouts: 'mid', goals: ['lean', 'muscle'], blockers: ['labels', 'price'], kinds: ['powder', 'bar', 'preworkout'] };
const ESTIMATE: Estimate = {
  path: [86, 89, 90, 91],
  dates: [0, 7, 14, 21].map((d) => new Date(2026, 11, 14 + d).getTime()),
  swaps: [
    { kind: 'bar', from: 80, to: 87, saving: 0.17 },
    { kind: 'powder', from: 87, to: 92, saving: 0.87 },
    { kind: 'preworkout', from: 92, to: 95, saving: 2.27 },
  ],
  saving: 3.3,
};

describe('Building your stack', () => {
  it("ticks off board 11's rows: each answer, then the swaps and the plan", () => {
    expect(buildingRows(BOARD, 100)).toEqual([
      { key: 'workouts', title: 'Training days', detail: '3 to 5 a week, 208 a year' },
      { key: 'goals', title: 'Goals', detail: 'Look leaner, recover and build muscle' },
      { key: 'blockers', title: "What's stopping you", detail: 'Labels, prices' },
      { key: 'swaps', title: 'Your swaps', detail: 'Checking all 100 products in the catalog' },
      { key: 'plan', title: 'Your plan', detail: 'Up next', now: 'Putting it together', done: 'Ready' },
    ]);
  });

  it('says Just the scores for no goal, and leaves out what was not answered', () => {
    const rows = buildingRows({ workouts: null, goals: [], blockers: [], kinds: [] }, 100);
    expect(rows.map((r) => r.key)).toEqual(['goals', 'swaps', 'plan']);
    expect(rows[0].detail).toBe('Just the scores');
  });
});

describe('Your plan is ready', () => {
  it("says back board 12's answers with what stack does, including the real saving", () => {
    expect(planRows(BOARD, ESTIMATE).map(({ key, said, does }) => ({ key, said, does }))).toEqual([
      { key: 'workouts', said: '3 to 5 workouts a week', does: 'Sized to 208 training days a year.' },
      { key: 'goals', said: 'Look leaner, build muscle', does: 'Sugar and protein flagged on every label.' },
      { key: 'kinds', said: 'Bars, powder and pre-workout', does: 'Three swaps lined up, the biggest first.' },
      { key: 'price', said: 'Clean stuff costs more', does: 'Not these: $686.40 less a year.' },
      { key: 'labels', said: 'Labels are hard to read', does: 'One score, one line. I read the rest.' },
    ]);
  });

  it('sizes the saving to the training days: 2, 4 and 6 a week make 104, 208 and 312 days of $3.30', () => {
    const price = (w: 'low' | 'mid' | 'high') => planRows({ ...BOARD, workouts: w }, ESTIMATE).find((r) => r.key === 'price')?.does;
    expect([price('low'), price('mid'), price('high')]).toEqual([
      'Not these: $343.20 less a year.',
      'Not these: $686.40 less a year.',
      'Not these: $1029.60 less a year.',
    ]);
    const days = (w: 'low' | 'mid' | 'high') => planRows({ ...BOARD, workouts: w }, ESTIMATE)[0].does;
    expect([days('low'), days('high')]).toEqual(['Sized to 104 training days a year.', 'Sized to 312 training days a year.']);
  });

  it('never claims a saving the swaps do not make', () => {
    const dearer = { ...ESTIMATE, saving: -0.4 };
    expect(planRows(BOARD, dearer).find((r) => r.key === 'price')?.does).toBe('Every swap shows its price per serving.');
    expect(planRows(BOARD, null).find((r) => r.key === 'price')?.does).toBe('Every swap shows its price per serving.');
    // With no saving to show, the worries keep the order they were asked in.
    expect(planRows(BOARD, dearer).slice(3).map((r) => r.key)).toEqual(['labels', 'price']);
  });

  it('reads naturally for one swap, no swaps, nothing picked and no goal', () => {
    const one = { ...ESTIMATE, swaps: ESTIMATE.swaps.slice(0, 1) };
    expect(planRows({ ...BOARD, kinds: ['bar'] }, one).find((r) => r.key === 'kinds')).toMatchObject({ said: 'Bars', does: 'One swap lined up.' });
    expect(planRows({ ...BOARD, kinds: ['other'] }, null).find((r) => r.key === 'kinds')).toMatchObject({
      said: 'Other supplements',
      does: 'Scan each one and I line up its swaps.',
    });
    expect(planRows({ ...BOARD, kinds: [] }, null).find((r) => r.key === 'kinds')).toMatchObject({ said: 'Nothing yet' });
    expect(planRows({ ...BOARD, goals: [] }, ESTIMATE).find((r) => r.key === 'goals')).toMatchObject({ said: 'Just the scores' });
    expect(planRows({ ...BOARD, goals: ['feel', 'energy'] }, ESTIMATE).find((r) => r.key === 'goals')?.does).toBe(
      'Additives and caffeine flagged on every label.',
    );
  });

  it('answers every blocker', () => {
    const all = planRows({ ...BOARD, blockers: ['labels', 'compare', 'price', 'trust', 'time'] }, ESTIMATE);
    expect(all.slice(3).map((r) => r.key)).toEqual(['price', 'labels', 'compare', 'trust', 'time']);
    for (const r of all) expect(r.does).toMatch(/\.$/);
  });
});

describe('the result', () => {
  it('targets a date the placeholder number of weeks out', () => {
    expect(targetDate(TODAY)).toBe('March 8');
  });

  it("leads with how they'll look or feel, for the first goal in list order", () => {
    const lean = resultText(['muscle', 'lean'], ESTIMATE, TODAY);
    expect(`${lean.before}${lean.highlight}${lean.after}`).toBe('Looking leaner by March 8 is a realistic target.');
    expect(lean.highlight).toBe('leaner by March 8');
    expect(lean.sub).toBe('Less added sugar, more protein per calorie. Three swaps, not a diet.');
    const said = (goals: Answers['goals']) => {
      const t = resultText(goals, ESTIMATE, TODAY);
      return `${t.before}${t.highlight}${t.after}`;
    };
    expect(said(['feel'])).toBe('Feeling better day to day by March 8 is a realistic target.');
    expect(said(['energy'])).toBe('Training with more energy by March 8 is a realistic target.');
    expect(said(['muscle'])).toBe('Recovering and building muscle by March 8 is a realistic target.');
  });

  it('with no goal, targets the stack’s real Clean score and date', () => {
    const t = resultText([], ESTIMATE, TODAY);
    expect(`${t.before}${t.highlight}${t.after}`).toBe('A Clean 91 stack by Jan 4 is a realistic target.');
    expect(t.sub).toBe('Three swaps, the biggest first.');
    const none = resultText([], null, TODAY);
    expect(`${none.before}${none.highlight}${none.after}`).toBe('A cleaner stack by March 8 is a realistic target.');
    expect(resultText(['lean'], null, TODAY).sub).toBe('Less added sugar, more protein per calorie.');
  });

  it('never talks about weight or bodies', () => {
    for (const goals of [[], ['feel'], ['lean'], ['energy'], ['muscle']] as const) {
      const t = resultText([...goals], ESTIMATE, TODAY);
      expect(`${t.before}${t.highlight}${t.after} ${t.sub}`).not.toMatch(/\b(pounds?|lbs?|kg|grams?|weight|body|fat)\b/i);
    }
  });
});
