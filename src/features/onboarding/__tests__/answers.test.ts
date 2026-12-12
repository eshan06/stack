import type { Estimate } from '../../../core/estimate';
import {
  blockersSaid,
  buildingRows,
  everySaid,
  genderSaid,
  goalRows,
  goalsSaid,
  kindsSaid,
  longTermPath,
  planRows,
  planTarget,
  planWhy,
  RESULT_ORDER,
  resultSecond,
  resultText,
  targetDate,
  weeklySaid,
  whySaid,
  workoutsSaid,
  type Answers,
} from '../answers';
import { GENDERS, WHYS } from '../../../core/onboarding';

jest.mock('../../../ui/components', () => ({ TintIcon: () => null }));

// Monday, Dec 14, 2026: the boards' today.
const TODAY = new Date(2026, 11, 14);
const BOARD: Answers = {
  workouts: 'mid',
  weekly: 5,
  goals: ['lean', 'muscle'],
  blockers: ['labels', 'price'],
  kinds: ['powder', 'bar', 'preworkout'],
  gender: null,
  why: null,
};
// Onboarding v3's boards: the same answers, with the gender and the why.
const V3: Answers = { ...BOARD, gender: 'female', why: 'confident' };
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

describe('the mascot says each pick back', () => {
  it('says the training days back, sized to a year', () => {
    expect(workoutsSaid('mid')).toEqual({ head: '3 to 5 a week.', body: "That's 208 training days a year. I'll size every number to them." });
    expect(workoutsSaid('low').body).toBe("That's 104 training days a year. I'll size every number to them.");
    expect(workoutsSaid('high').head).toBe('6 or more.');
  });

  it('adds the weekly target up over its first four weeks, from today', () => {
    expect(weeklySaid(5, TODAY)).toEqual({ head: '5 labels a week.', body: "That's 20 by Jan 11. I'll keep count on Home." });
    expect(weeklySaid(5, new Date(2026, 11, 9)).body).toBe("That's 20 by Jan 6. I'll keep count on Home.");
    expect(weeklySaid(3, TODAY).body).toBe("That's 12 by Jan 11. I'll keep count on Home.");
    expect(weeklySaid(10, TODAY).head).toBe('10 labels a week.');
    expect(weeklySaid('all', TODAY)).toEqual({ head: 'Every label you buy.', body: "No exceptions. I'll keep count on Home." });
  });

  it('says the worries back in question order, and counts three or more', () => {
    expect(blockersSaid(['price', 'labels'])).toEqual({ head: 'Labels and prices.', body: 'I read the labels. Every swap shows its price per serving.' });
    expect(blockersSaid(['time'])).toEqual({ head: 'Time.', body: 'A scan takes a second.' });
    expect(blockersSaid(['trust', 'compare'])).toEqual({ head: 'Choices and hype.', body: 'I compare them for you. I read past the hype.' });
    expect(blockersSaid(['labels', 'compare', 'trust'])).toEqual({ head: 'Three of them.', body: 'Each comes back on your plan, with what I do about it.' });
    expect(blockersSaid(['labels', 'compare', 'price', 'trust', 'time'])?.head).toBe('All five.');
    expect(blockersSaid([])).toBeNull();
  });

  it('says the kinds back, bars first, or nothing yet', () => {
    expect(kindsSaid(['powder', 'bar', 'preworkout'], false)).toEqual({ head: 'Bars, powder, pre-workout.', body: "I'll line up a swap for each, the biggest first." });
    expect(kindsSaid(['other'], false)).toEqual({ head: 'Other supplements.', body: "I'll line up the best swap for it." });
    expect(kindsSaid(['other', 'shake'], false)?.head).toBe('Shakes, others.');
    // Counted past three, and at three when one is other supplements: the list would run long.
    expect(kindsSaid(['other', 'shake', 'bar'], false)?.head).toBe('Three kinds.');
    expect(kindsSaid(['shake', 'bar', 'powder', 'preworkout'], false)?.head).toBe('Four kinds.');
    expect(kindsSaid(['shake', 'bar', 'powder', 'preworkout', 'other'], false)?.head).toBe('All five kinds.');
    expect(kindsSaid([], true)).toEqual({ head: 'Nothing yet.', body: "Fine. I'll start with your first scan." });
    expect(kindsSaid([], false)).toBeNull();
  });

  it('says the goals back with what it flags and checks on every label', () => {
    expect(goalsSaid(['muscle', 'lean'], false)).toEqual({ head: 'Leaner, and more muscle.', body: "I'll flag added sugar and check the protein on every label." });
    expect(goalsSaid(['feel'], false)).toEqual({ head: 'Feeling better.', body: "I'll flag additives on every label." });
    expect(goalsSaid(['energy', 'muscle'], false)?.body).toBe("I'll check the caffeine and protein on every label.");
    expect(goalsSaid(['feel', 'lean', 'energy'], false)).toEqual({
      head: 'Three goals.',
      body: "I'll flag additives and added sugar, and check the caffeine on every label.",
    });
    expect(goalsSaid(['muscle', 'energy', 'lean', 'feel'], false)).toEqual({
      head: 'All four.',
      body: "I'll flag additives and added sugar, and check the caffeine and protein on every label.",
    });
    expect(goalsSaid([], true)).toEqual({ head: 'Just the scores.', body: 'Every flag on every label, each with why.' });
    expect(goalsSaid([], false)).toBeNull();
  });

  it('says the gender back: it stays on this phone and only words the plan', () => {
    expect(genderSaid('female')).toEqual({ head: 'Got it.', body: 'It stays on this phone. I only use it to word your plan.' });
    expect(genderSaid('male')).toEqual(genderSaid('female'));
    expect(genderSaid('unsaid')).toEqual({ head: 'No problem.', body: 'Your plan works just the same without it.' });
  });

  it('says each reason why back', () => {
    expect(whySaid('confident')).toEqual({ head: 'Confidence, then.', body: 'Every swap is one less label to second-guess.' });
    expect(whySaid('event')).toEqual({ head: 'Something to aim for.', body: 'Your biggest swaps go first, so they count by then.' });
    expect(whySaid('health').head).toBe('In it for the long run.');
    expect(whySaid('perform').head).toBe('Better sessions, then.');
    expect(whySaid('other')).toEqual({ head: 'Fair enough.', body: "Your reason, your plan. I'll keep it simple." });
  });

  it('lists every line each question can say, for the bubble to keep room for the tallest', () => {
    expect(everySaid('gender', TODAY)).toEqual(GENDERS.map(genderSaid));
    expect(everySaid('why', TODAY)).toEqual(WHYS.map(whySaid));
    expect(everySaid('workouts', TODAY)).toHaveLength(3);
    expect(everySaid('weekly', TODAY).map((l) => l.head)).toEqual(['3 labels a week.', '5 labels a week.', '10 labels a week.', 'Every label you buy.']);
    expect(everySaid('stopping', TODAY)).toHaveLength(31);
    expect(everySaid('take', TODAY)).toHaveLength(32);
    expect(everySaid('goal', TODAY)).toHaveLength(16);
    expect(everySaid('take', TODAY)[0].head).toBe('Nothing yet.');
    expect(everySaid('take', TODAY)).toContainEqual(kindsSaid(['bar', 'powder', 'preworkout'], false));
    expect(everySaid('goal', TODAY)).toContainEqual(goalsSaid(['lean', 'muscle'], false));
  });

  it('never rates the person', () => {
    const lines = [
      workoutsSaid('low'),
      weeklySaid(3, TODAY),
      blockersSaid(['labels', 'compare', 'price', 'trust', 'time']),
      kindsSaid(['shake'], false),
      goalsSaid(['feel', 'lean', 'energy', 'muscle'], false),
      ...GENDERS.map(genderSaid),
      ...WHYS.map(whySaid),
    ];
    for (const l of lines) expect(`${l?.head} ${l?.body}`).not.toMatch(/\b(lazy|great job|good job|bad|weak|pounds?|weight|body|fat)\b/i);
  });
});

describe('Building your stack', () => {
  it("ticks off board 12's rows: each answer, then the swaps and the plan", () => {
    expect(buildingRows(BOARD, 100)).toEqual([
      { key: 'workouts', title: 'Training days', detail: '3 to 5 a week, 208 a year' },
      { key: 'weekly', title: 'Your week', detail: '5 labels, counted on Home' },
      { key: 'goals', title: 'Goals', detail: 'Look leaner, recover and build muscle' },
      { key: 'blockers', title: "What's stopping you", detail: 'Labels, prices' },
      { key: 'swaps', title: 'Your swaps', detail: 'Checking all 100 products in the catalog' },
      { key: 'plan', title: 'Your plan', detail: 'Up next', now: 'Putting it together', done: 'Ready' },
    ]);
  });

  it('says Just the scores for no goal, and leaves out what was not answered', () => {
    const rows = buildingRows({ workouts: null, weekly: null, goals: [], blockers: [], kinds: [], gender: null, why: null }, 100);
    expect(rows.map((r) => r.key)).toEqual(['goals', 'swaps', 'plan']);
    expect(rows[0].detail).toBe('Just the scores');
    expect(buildingRows({ ...BOARD, weekly: 'all' }, 100).find((r) => r.key === 'weekly')?.detail).toBe('Every label, counted on Home');
  });

  it('says the plan is built for the why once it is ready, and Ready for Something else (onboarding v3 board 14)', () => {
    const plan = (a: Answers) => buildingRows(a, 100).find((r) => r.key === 'plan')?.done;
    expect(plan(V3)).toBe('Built for more confidence');
    expect(plan({ ...V3, why: 'event' })).toBe("Built for what's coming up");
    expect(plan({ ...V3, why: 'health' })).toBe('Built for the long run');
    expect(plan({ ...V3, why: 'perform' })).toBe('Built for better sessions');
    expect(plan({ ...V3, why: 'other' })).toBe('Ready');
    // The gender changes no row of Building.
    expect(buildingRows(V3, 100).filter((r) => r.key !== 'plan')).toEqual(buildingRows(BOARD, 100).filter((r) => r.key !== 'plan'));
  });
});

// Board b01 (App Store fixes): the long-term screen says only what is real, the Clean path after
// each swap and the person's own goals and why. Its line starts at the plan's "Typical today", the
// beta placeholder the project owner kept. Rejects: made-up curves, a lifts chart, or a promised outcome.
describe('the long-term screen', () => {
  it('draws the Clean path from the plan\'s typical today, then the real score after each swap', () => {
    expect(longTermPath(ESTIMATE)).toEqual({
      points: [65, 89, 90, 91],
      labels: ['Today', 'Dec 21', 'Dec 28', 'Jan 4'],
      caption: "A typical bar, powder and pre-workout today, then each one's top swap.",
    });
    const one = { path: [80, 87], dates: ESTIMATE.dates.slice(0, 2), swaps: [ESTIMATE.swaps[0]] };
    expect(longTermPath(one)).toEqual({ points: [60, 87], labels: ['Today', 'Dec 21'], caption: 'A typical bar today, then its top swap.' });
    expect(longTermPath(null)).toBeNull();
    expect(longTermPath({ ...ESTIMATE, swaps: [] })).toBeNull();
  });

  it('says each goal back with what stack does about it on every label, then the why', () => {
    expect(goalRows(['muscle', 'lean'], 'confident').map((r) => [r.title, r.detail])).toEqual([
      ['Look leaner', 'I flag added sugar on every label.'],
      ['Recover and build muscle', 'I check the protein on every label.'],
      ['Feel more confident', 'Why it matters to you.'],
    ]);
    expect(goalRows(['feel', 'energy'], null).map((r) => r.detail)).toEqual(['I flag additives on every label.', 'I check the caffeine on every label.']);
    expect(goalRows([], 'other').map((r) => [r.title, r.detail])).toEqual([['Just the scores', 'Every flag on every label.']]);
    const text = WHYS.flatMap((w) => goalRows(['lean', 'muscle', 'energy', 'feel'], w)).map((r) => `${r.title} ${r.detail}`).join(' ');
    expect(text).not.toMatch(/\bby \w+ \d|lifts|weeks|pounds|lbs|\d+ ?g\b/i);
  });
});

describe('Your plan is ready', () => {
  it("says back the answers with what stack does, the weekly target first, and only the leading worry (v3 board 15)", () => {
    // The swaps are the hero's, so what is in the stack is not said again; of the worries, the one
    // answered with the real saving leads and stands alone.
    expect(planRows(BOARD, ESTIMATE, TODAY).map(({ key, said, does }) => ({ key, said, does }))).toEqual([
      { key: 'weekly', said: '5 labels a week', does: 'Counted on Home. 20 by Jan 11.' },
      { key: 'workouts', said: '3 to 5 workouts a week', does: 'Sized to 208 training days a year.' },
      { key: 'goals', said: 'Look leaner, build muscle', does: 'Sugar and protein flagged on every label.' },
      { key: 'price', said: 'Clean stuff costs more', does: 'Not these: $686 less a year.' },
    ]);
  });

  it('leads with Clean today, a placeholder per kind, then the real score after every swap (v3 board 15)', () => {
    // Bar, powder and pre-workout: placeholders 60, 70 and 65 average 65; the estimate ends at 91.
    expect(planTarget(ESTIMATE)).toEqual({ before: 65, after: 91, by: 'Jan 4', swaps: 'Three swaps, the biggest first.' });
    const one = { ...ESTIMATE, path: [80, 87], dates: ESTIMATE.dates.slice(0, 2), swaps: ESTIMATE.swaps.slice(0, 1) };
    expect(planTarget(one)).toMatchObject({ before: 60, after: 87, swaps: 'One swap, lined up first.' });
    // Never a Clean today above the estimate's own start.
    expect(planTarget({ ...ESTIMATE, path: [50, 70, 80, 90] })?.before).toBe(50);
    expect([planTarget(null), planTarget({ ...ESTIMATE, swaps: [] })]).toEqual([null, null]);
  });

  it('sizes the saving to the training days: 2, 4 and 6 a week make 104, 208 and 312 days of $3.30', () => {
    const price = (w: 'low' | 'mid' | 'high') => planRows({ ...BOARD, workouts: w }, ESTIMATE, TODAY).find((r) => r.key === 'price')?.does;
    expect([price('low'), price('mid'), price('high')]).toEqual([
      'Not these: $343 less a year.',
      'Not these: $686 less a year.',
      'Not these: $1,030 less a year.',
    ]);
    const days = (w: 'low' | 'mid' | 'high') => planRows({ ...BOARD, workouts: w }, ESTIMATE, TODAY).find((r) => r.key === 'workouts')?.does;
    expect([days('low'), days('high')]).toEqual(['Sized to 104 training days a year.', 'Sized to 312 training days a year.']);
  });

  it('never claims a saving the swaps do not make', () => {
    const dearer = { ...ESTIMATE, saving: -0.4 };
    const onlyPrice = { ...BOARD, blockers: ['price'] as Answers['blockers'] };
    expect(planRows(onlyPrice, dearer, TODAY).find((r) => r.key === 'price')?.does).toBe('Every swap shows its price per serving.');
    expect(planRows(onlyPrice, null, TODAY).find((r) => r.key === 'price')?.does).toBe('Every swap shows its price per serving.');
    // With no saving to show, the first worry asked leads instead.
    expect(planRows(BOARD, dearer, TODAY).slice(3).map((r) => r.key)).toEqual(['labels']);
  });

  it('reads naturally for one swap, no swaps, nothing picked and no goal', () => {
    const one = { ...ESTIMATE, swaps: ESTIMATE.swaps.slice(0, 1) };
    expect(planRows({ ...BOARD, kinds: ['bar'] }, one, TODAY).find((r) => r.key === 'kinds')).toBeUndefined();
    expect(planRows({ ...BOARD, kinds: ['other'] }, null, TODAY).find((r) => r.key === 'kinds')).toMatchObject({
      said: 'Other supplements',
      does: 'Scan each one and I line up its swaps.',
    });
    expect(planRows({ ...BOARD, kinds: [] }, null, TODAY).find((r) => r.key === 'kinds')).toMatchObject({ said: 'Nothing yet' });
    expect(planRows({ ...BOARD, goals: [] }, ESTIMATE, TODAY).find((r) => r.key === 'goals')).toMatchObject({ said: 'Just the scores' });
    expect(planRows({ ...BOARD, goals: ['feel', 'energy'] }, ESTIMATE, TODAY).find((r) => r.key === 'goals')?.does).toBe(
      'Additives and caffeine flagged on every label.',
    );
  });

  it('says every label back for that target, and leaves the target out when it was never asked', () => {
    expect(planRows({ ...BOARD, weekly: 'all' }, ESTIMATE, TODAY)[0]).toMatchObject({ key: 'weekly', said: 'Every label I buy', does: 'Counted on Home, every one.' });
    expect(planRows({ ...BOARD, weekly: 10 }, ESTIMATE, TODAY)[0].does).toBe('Counted on Home. 40 by Jan 11.');
    expect(planRows({ ...BOARD, weekly: null }, ESTIMATE, TODAY)[0].key).toBe('workouts');
  });

  it('words the training row with the gender, and only that row (onboarding v3 board 15)', () => {
    const rows = planRows(V3, ESTIMATE, TODAY);
    expect(rows.find((r) => r.key === 'workouts')).toMatchObject({ said: 'Female, 3 to 5 workouts a week', does: 'Sized to 208 training days a year.' });
    expect(planRows({ ...V3, gender: 'male' }, ESTIMATE, TODAY).find((r) => r.key === 'workouts')?.said).toBe('Male, 3 to 5 workouts a week');
    expect(planRows({ ...V3, gender: 'unsaid' }, ESTIMATE, TODAY).find((r) => r.key === 'workouts')?.said).toBe('3 to 5 workouts a week');
    expect(rows.filter((r) => r.key !== 'workouts')).toEqual(planRows(BOARD, ESTIMATE, TODAY).filter((r) => r.key !== 'workouts'));
  });

  it('opens with the why said back, and with nothing for no why or Something else', () => {
    expect(planWhy('confident')).toEqual({ before: 'You said you want to ', bold: 'feel more confident', after: ". Here's how I get you there." });
    expect(planWhy('event')?.bold).toBe("be ready for what's coming up");
    expect(planWhy('health')?.bold).toBe('stay healthy for the long run');
    expect(planWhy('perform')?.bold).toBe('perform better in the gym');
    expect([planWhy('other'), planWhy(null)]).toEqual([null, null]);
  });

  it('answers each blocker when it leads', () => {
    for (const b of ['labels', 'compare', 'price', 'trust', 'time'] as const) {
      const rows = planRows({ ...BOARD, blockers: [b] }, null, TODAY);
      expect(rows.map((r) => r.key)).toEqual(['weekly', 'workouts', 'goals', 'kinds', b]);
      for (const r of rows) expect(r.does).toMatch(/\.$/);
    }
    expect(planRows({ ...BOARD, blockers: ['labels', 'compare', 'price', 'trust', 'time'] }, ESTIMATE, TODAY).slice(3).map((r) => r.key)).toEqual(['price']);
  });
});

describe('the result', () => {
  it('targets a date the placeholder number of weeks out', () => {
    expect(targetDate(TODAY)).toBe('March 8');
  });

  it("leads with how they'll look or feel, for the most tangible goal picked", () => {
    expect(RESULT_ORDER).toEqual(['lean', 'muscle', 'energy', 'feel']);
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
    // Feeling better comes last, even though it is first on "What are you after?".
    expect(said(['feel', 'energy'])).toBe('Training with more energy by March 8 is a realistic target.');
    expect(said(['feel', 'muscle', 'energy'])).toBe('Recovering and building muscle by March 8 is a realistic target.');
  });

  it('shows a second goal picked under the headline, and nothing for one goal or none', () => {
    expect(resultSecond(['lean', 'muscle'], TODAY)).toEqual({
      icon: 'dumbbell',
      color: expect.any(String),
      title: 'Building muscle by March 8, too',
      detail: 'More protein, from better sources.',
    });
    expect(resultSecond(['feel', 'energy'], TODAY)?.title).toBe('Feeling better by March 8, too');
    expect(resultSecond(['feel', 'muscle', 'energy'], TODAY)?.title).toBe('More energy to train by March 8, too');
    expect(resultSecond(['muscle', 'lean'], TODAY)?.detail).toBe('More protein, from better sources.');
    expect(resultSecond(['energy', 'lean'], TODAY)?.title).toBe('More energy to train by March 8, too');
    expect([resultSecond(['lean'], TODAY), resultSecond([], TODAY)]).toEqual([null, null]);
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
    for (const goals of [[], ['feel'], ['lean'], ['energy'], ['muscle'], ['lean', 'muscle', 'energy', 'feel']] as const) {
      const t = resultText([...goals], ESTIMATE, TODAY);
      const second = resultSecond([...goals], TODAY);
      expect(`${t.before}${t.highlight}${t.after} ${t.sub} ${second?.title ?? ''} ${second?.detail ?? ''}`).not.toMatch(
        /\b(pounds?|lbs?|kg|grams?|weight|body|fat)\b/i,
      );
    }
    for (const a of ['feel', 'lean', 'energy', 'muscle'] as const)
      for (const b of ['feel', 'lean', 'energy', 'muscle'] as const) {
        const second = resultSecond([a, b], TODAY);
        if (a !== b) expect(`${second?.title} ${second?.detail}`).not.toMatch(/\b(pounds?|lbs?|kg|grams?|weight|body|fat)\b/i);
      }
  });
});
