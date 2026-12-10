import rulesJson from '../../../rules/rules.json';
import { RULES } from '../__fixtures__/rules';
import { isNewerVersion, methodVersion, parseRules, type CleanRule } from '../rules';

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

describe('rules/rules.json', () => {
  it('passes its own checks', () => {
    const parsed = parseRules(rulesJson);
    expect(parsed.ok ? [] : parsed.errors).toEqual([]);
  });

  it('is version 1.3, method v1.3', () => {
    expect(RULES.version).toMatch(/^1\.3\.\d+$/);
    expect(methodVersion(RULES)).toBe('1.3');
  });

  it('holds the default Clean rules C1 to C7 and the avoid-list rules C8 to C11, and nothing else', () => {
    const ids = RULES.clean.rules.map((r) => r.id).sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
    expect(ids).toEqual(['C1', 'C2', 'C3', 'C4', 'C5', 'C6', 'C7', 'C8', 'C9', 'C10', 'C11']);
  });

  it('puts C1 to C6 in everyone’s score, makes C7 switchable, and C8 to C11 opt-in', () => {
    const applies = Object.fromEntries(RULES.clean.rules.map((r) => [r.id, r.applies]));
    for (const id of ['C1', 'C2', 'C3', 'C4', 'C5', 'C6']) expect(applies[id]).toBe('always');
    expect(applies.C7).toBe('switchable');
    for (const id of ['C8', 'C9', 'C10', 'C11']) expect(applies[id]).toBe('opt-in');
  });

  it('gives every avoid-list pick 5 points, as the approved design says', () => {
    for (const r of RULES.clean.rules.filter((r) => r.applies !== 'always')) {
      expect(r.kind === 'nutrient' ? null : r.points).toBe(5);
    }
  });

  it('says which scores each change moved, so Progress ticks only the chart that changed', () => {
    for (const change of rulesJson.changes) expect(Array.isArray(change.scores)).toBe(true);
    const byVersion = Object.fromEntries(RULES.changes.map((c) => [c.version, c.scores]));
    expect(byVersion['1.2.0']).toEqual(['gains']);
    expect(byVersion['1.1.0']).toEqual([]);
  });

  it('uses the FDA proposed package-front cut-offs for C1 to C3', () => {
    const byId = Object.fromEntries(RULES.clean.rules.map((r) => [r.id, r])) as Record<string, CleanRule>;
    expect(byId.C1).toMatchObject({ nutrient: 'addedSugarG', lowMax: 2.5, highMin: 10, points: { medium: 10, high: 25 } });
    expect(byId.C2).toMatchObject({ nutrient: 'satFatG', lowMax: 1, highMin: 4, points: { medium: 5, high: 15 } });
    expect(byId.C3).toMatchObject({ nutrient: 'sodiumMg', lowMax: 115, highMin: 460, points: { medium: 3, high: 10 } });
  });
});

describe('every rule has its evidence', () => {
  const all = [
    ...RULES.gains.rules.map((r) => ({ id: r.id, evidence: r.evidence, sources: r.sources })),
    ...RULES.clean.rules.map((r) => ({ id: r.id, evidence: r.evidence, sources: r.sources })),
  ];

  it.each(all.map((r) => [r.id, r] as const))('%s has a grade and at least one source with a title and link', (_id, rule) => {
    expect(['opinion', 'weak', 'moderate', 'strong']).toContain(rule.evidence.grade);
    expect(rule.sources.length).toBeGreaterThan(0);
    for (const s of rule.sources) {
      expect(s.title.trim()).not.toBe('');
      expect(s.url).toMatch(/^https:\/\/\S+$/);
    }
  });

  it('refuses a rule without a source', () => {
    const broken = clone(rulesJson) as { clean: { rules: { sources: unknown[] }[] } };
    broken.clean.rules[0].sources = [];
    const parsed = parseRules(broken);
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.errors).toContain('clean.rules[0].sources: every rule needs at least one source');
  });

  it('refuses a rule without a grade', () => {
    const broken = clone(rulesJson) as { gains: { rules: { evidence: { grade?: string } }[] } };
    delete broken.gains.rules[0].evidence.grade;
    expect(parseRules(broken).ok).toBe(false);
  });

  it('refuses a source link that is not https', () => {
    const broken = clone(rulesJson) as { clean: { rules: { sources: { url: string }[] }[] } };
    broken.clean.rules[1].sources[0].url = 'http://example.com';
    expect(parseRules(broken).ok).toBe(false);
  });
});

describe('wording', () => {
  const texts: [string, string][] = [];
  for (const r of RULES.clean.rules) {
    for (const [field, value] of Object.entries({ title: r.title, why: r.why, note: r.note, info: r.info, evidence: r.evidence.note, label: r.evidence.label, avoid: r.avoid?.detail })) {
      if (value) texts.push([`${r.id}.${field}`, value]);
    }
  }
  for (const r of RULES.gains.rules) texts.push([`${r.id}.summary`, r.summary], [`${r.id}.evidence`, r.evidence.note]);

  it.each(texts)('%s never says "toxic", never says "times the limit", and uses no em dash', (_where, text) => {
    expect(text).not.toMatch(/toxic/i);
    expect(text).not.toMatch(/times (?:the|over the|above the) (?:limit|safe)/i);
    expect(text).not.toMatch(/\d+\s*x\s+(?:the\s+)?limit/i);
    expect(text).not.toContain('—');
  });

  it('explains every deduction in "we" voice', () => {
    for (const r of RULES.clean.rules) expect(r.why).toMatch(/\bwe (?:rate|deduct|take)\b/i);
  });

  it('says every avoid-list rule is the user’s own preference', () => {
    for (const r of RULES.clean.rules.filter((r) => r.applies === 'opt-in')) {
      expect(r.why).toMatch(/\byour (?:own )?(?:avoid list|clean score|preference)|you pick\b/i);
      expect(r.pointsText).toMatch(/if you pick it/);
    }
  });
});

describe('parseRules refuses what the app cannot use', () => {
  it.each([['not an object'], [null], [[]], [{}]])('refuses %p', (value: unknown) => {
    expect(parseRules(value).ok).toBe(false);
  });

  it('reads a change log saved before changes named their scores as changing no score', () => {
    const old = clone(rulesJson) as { changes: { scores?: string[] }[] };
    for (const change of old.changes) delete change.scores;
    const parsed = parseRules(old);
    expect(parsed.ok && parsed.rules.changes.every((c) => c.scores.length === 0)).toBe(true);
  });

  it('refuses a change that names a score the rules do not make', () => {
    const broken = clone(rulesJson) as { changes: { scores: string[] }[] };
    broken.changes[0].scores = ['health'];
    expect(parseRules(broken).ok).toBe(false);
  });

  it('refuses another schema', () => {
    expect(parseRules({ ...clone(rulesJson), schema: 2 }).ok).toBe(false);
  });

  it('refuses a version that is not major.minor.patch', () => {
    expect(parseRules({ ...clone(rulesJson), version: '1.0' }).ok).toBe(false);
  });

  it('refuses a Gains part whose full mark is not above its zero mark', () => {
    const broken = clone(rulesJson) as { gains: { parts: { density: { fullAt: number } } } };
    broken.gains.parts.density.fullAt = 5;
    expect(parseRules(broken).ok).toBe(false);
  });

  it.each(['G1', 'G2', 'G3', 'G4', 'G5'])('refuses a Gains rules list that lacks %s', (id) => {
    const broken = clone(rulesJson);
    broken.gains.rules = broken.gains.rules.filter((r) => r.id !== id);
    const parsed = parseRules(broken);
    expect(parsed.ok).toBe(false);
    expect(parsed.ok ? [] : parsed.errors.join(' ')).toContain(`missing rule ${id}`);
  });

  it('refuses a missing protein source', () => {
    const broken = clone(rulesJson) as { gains: { quality: { sources: Record<string, unknown> } } };
    delete broken.gains.quality.sources.pea;
    expect(parseRules(broken).ok).toBe(false);
  });

  it('refuses upper-case match terms and duplicate ids', () => {
    const upper = clone(rulesJson) as { clean: { rules: { match?: { names: { terms: string[] }[] } }[] } };
    upper.clean.rules.find((r) => r.match)!.match!.names[0].terms[0] = 'Red 40';
    expect(parseRules(upper).ok).toBe(false);

    const dupes = clone(rulesJson) as { clean: { rules: { id: string }[] } };
    dupes.clean.rules[1].id = dupes.clean.rules[0].id;
    expect(parseRules(dupes).ok).toBe(false);
  });

  it('refuses a switchable or opt-in rule with no avoid-list wording', () => {
    const broken = clone(rulesJson) as { clean: { rules: { applies: string; avoid?: unknown }[] } };
    delete broken.clean.rules.find((r) => r.applies === 'opt-in')!.avoid;
    expect(parseRules(broken).ok).toBe(false);
  });
  describe('the everyday formula', () => {
    type Everyday = {
      proteinFoodAt: unknown;
      nutriScore: { sugarsG: { food: number[] }; fvlPct: { food: unknown[] } };
      toScore: { food: [number, number][]; beverage?: unknown };
      levels: { food: { saltG: { low: number; high: number } }; energyPoints: { low: number; high: number } };
      sources: unknown[];
    };
    const broken = (change: (e: Everyday) => void) => {
      const rules = clone(rulesJson) as unknown as { clean: { everyday?: Everyday } };
      change(rules.clean.everyday!);
      const parsed = parseRules(rules);
      return parsed.ok ? '' : parsed.errors.join(' ');
    };

    it('refuses rules without it: an app on rules 1.3 cannot score everyday foods without the formula', () => {
      const rules = clone(rulesJson) as unknown as { clean: { everyday?: unknown } };
      delete rules.clean.everyday;
      expect(parseRules(rules).ok).toBe(false);
    });

    it('refuses thresholds that do not rise', () => {
      expect(broken((e) => (e.nutriScore.sugarsG.food[3] = 1))).toContain('clean.everyday.nutriScore.sugarsG.food: expected each number above the one before');
    });

    it('refuses a scale whose points do not rise or whose score leaves 0 to 100', () => {
      expect(broken((e) => (e.toScore.food[1][0] = -10))).toContain('clean.everyday.toScore.food: expected x to rise');
      expect(broken((e) => (e.toScore.food[0][1] = 120))).toContain('clean.everyday.toScore.food[0][1]');
      expect(broken((e) => delete e.toScore.beverage)).toContain('clean.everyday.toScore.beverage');
    });

    it('refuses level cut-offs whose high is not above their low', () => {
      expect(broken((e) => (e.levels.food.saltG.high = 0.3))).toContain('clean.everyday.levels.food.saltG: high must be above low');
      expect(broken((e) => (e.levels.energyPoints.high = 2))).toContain('clean.everyday.levels.energyPoints: high must be above low');
    });

    it('refuses a missing protein-food line or sources', () => {
      expect(broken((e) => (e.proteinFoodAt = 'five'))).toContain('clean.everyday.proteinFoodAt');
      expect(broken((e) => (e.sources = []))).toContain('clean.everyday.sources');
    });

    it('refuses a fruit and vegetable step that is not [share, points]', () => {
      expect(broken((e) => (e.nutriScore.fvlPct.food[0] = 40))).toContain('clean.everyday.nutriScore.fvlPct.food[0]: expected [x, y]');
    });
  });
});

describe('versions', () => {
  it('compares versions number by number', () => {
    expect(isNewerVersion('1.0.1', '1.0.0')).toBe(true);
    expect(isNewerVersion('1.10.0', '1.9.9')).toBe(true);
    expect(isNewerVersion('1.0.0', '1.0.0')).toBe(false);
    expect(isNewerVersion('0.9.0', '1.0.0')).toBe(false);
  });
});
