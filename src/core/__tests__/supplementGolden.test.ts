/**
 * The supplement golden set: 50 real NIH DSLD labels, 30 of them pre-workouts, 5 with an
 * ingredient FDA has acted on, and 15 protein and other powders. Expected results come from an
 * independent worksheet that reads the raw DSLD JSON and the method as rules/rules.json states
 * it, not from this code. The companion table is in docs/golden-set.md ("Supplement safety").
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { type DsldLabel, type DsldRow } from '../dsld';
import PINS from '../__fixtures__/supplement-golden.json';
import { RULES } from '../__fixtures__/rules';
import { computeSafety, isFullCard, type SafetyCard } from '../safety';
import { parseDsldSupplement } from '../supplement';

type Pin = {
  dsld: number;
  name: string;
  checks: Record<string, { status: string; summary: string }>;
  hiddenDoses: number;
  caffeineMg: number;
  caffeineUnknown: number;
  stimulants: string[];
  passed: number;
};

const pins = PINS as Pin[];

function raw(id: number): DsldLabel {
  return JSON.parse(readFileSync(join(__dirname, '..', '__fixtures__', 'supplements', `dsld-${id}.json`), 'utf8')) as DsldLabel;
}

function card(id: number): SafetyCard {
  const result = computeSafety(parseDsldSupplement(null, raw(id)), RULES.safety);
  if (!result) throw new Error(`DSLD ${id} has no Supplement Facts rows`);
  return result;
}

it('holds 50 labels, at least 30 of them pre-workouts and 5 with a banned stimulant', () => {
  expect(pins).toHaveLength(50);
  expect(new Set(pins.map((p) => p.dsld)).size).toBe(50);
  expect(pins.filter((p) => p.checks.caffeine.status !== 'pass' || p.caffeineMg > 0).length).toBeGreaterThanOrEqual(30);
  expect(pins.filter((p) => p.stimulants.length > 0)).toHaveLength(5);
});

describe.each(pins.map((p) => [`${p.dsld} ${p.name}`, p] as const))('%s', (_, pin) => {
  const result = card(pin.dsld);

  it('gets every check the worksheet got', () => {
    const got = Object.fromEntries(result.checks.map((c) => [c.id, { status: c.status, summary: c.summary }]));
    expect(got).toEqual(pin.checks);
    expect(result.passed).toBe(pin.passed);
  });

  it('is a full safety card: every result has evidence and at least one source', () => {
    expect(isFullCard(result)).toBe(true);
    for (const check of result.checks) {
      expect(check.lines.length).toBeGreaterThan(0);
      expect(check.sources.length).toBeGreaterThan(0);
      for (const s of [...check.sources, ...check.links]) expect(s.url).toMatch(/^https:\/\//);
      expect(check.why.trim()).not.toBe('');
    }
  });

  it('adds up caffeine as the worksheet did', () => {
    const caffeine = result.checks.find((c) => c.id === 'caffeine')!;
    expect(caffeine.meter?.mg ?? 0).toBe(pin.caffeineMg);
    expect(caffeine.meter?.unknown ?? 0).toBe(pin.caffeineUnknown);
  });
});

/** Blend rows straight from DSLD, with how many of their parts give no amount. */
function dsldBlends(label: DsldLabel): { name: string; hidden: number }[] {
  const out: { name: string; hidden: number }[] = [];
  const amountOf = (r: DsldRow) => r.quantity?.find((q) => (q.servingSizeOrder ?? 1) === 1) ?? r.quantity?.[0];
  const dosed = (r: DsldRow) => {
    const q = amountOf(r);
    return typeof q?.quantity === 'number' && (q.unit ?? '').toLowerCase() !== 'np';
  };
  const walk = (rows: DsldRow[] | undefined) => {
    for (const r of rows ?? []) {
      if ((r.category ?? '').toLowerCase() === 'blend') {
        const parts = r.nestedRows?.length ? r.nestedRows : (r.forms ?? []).map((f) => ({ name: f.name }) as DsldRow);
        const single = parts.length === 1 && dosed(r);
        const hidden = single ? 0 : parts.filter((p) => !dosed(p) && !((p.category ?? '').toLowerCase() === 'blend' && p.nestedRows?.length)).length;
        if (hidden > 0) out.push({ name: r.name ?? '', hidden });
      }
      walk(r.nestedRows);
    }
  };
  walk(label.ingredientRows);
  return out;
}

it("finds exactly the blends DSLD marks as blends with undosed parts, on every label", () => {
  for (const pin of pins) {
    const expected = dsldBlends(raw(pin.dsld));
    const blend = card(pin.dsld).checks.find((c) => c.id === 'blend')!;
    expect({ id: pin.dsld, hidden: expected.reduce((n, b) => n + b.hidden, 0) }).toEqual({ id: pin.dsld, hidden: pin.hiddenDoses });
    // Each hiding blend heads its own lines, by its DSLD name.
    for (const b of expected) expect(blend.lines.some((l) => l.title === b.name)).toBe(true);
    expect(blend.status).toBe(expected.length > 0 ? 'caution' : 'pass');
  }
});

it('names the banned stimulants FDA has acted on, and only on those labels', () => {
  for (const pin of pins) {
    const check = card(pin.dsld).checks.find((c) => c.id === 'stimulants')!;
    expect({ id: pin.dsld, status: check.status }).toEqual({ id: pin.dsld, status: pin.stimulants.length > 0 ? 'fail' : 'pass' });
  }
});
