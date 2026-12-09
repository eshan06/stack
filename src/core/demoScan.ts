/**
 * Onboarding's "Here's what a scan shows" (approved M6 board 2): one real bar from the golden
 * set (docs/golden-set.md, product 31), scored by the same engine and rules as any scan, so the
 * numbers on that screen move with the rules and can never drift from a real Result.
 */
import { computeClean, type CleanFinding, type CleanResult, type CleanUnscorable } from './clean';
import { computeGains, type GainsResult, type Unscorable } from './gains';
import type { Product } from './product';
import type { Rules } from './rules';

/** USDA FoodData Central, FDC ID 1927615, as the golden set records it. */
export const DEMO_PRODUCT: Product = {
  code: '0748927055726',
  name: 'ON Deliciously Whipped Protein Snack',
  brand: null,
  category: 'bar',
  servingLabel: '1 bar (63 g)',
  proteinG: 20,
  kcal: 240,
  addedSugarG: 3,
  satFatG: 4,
  sodiumMg: 170,
  sugarAlcoholG: null,
  ingredients:
    'PROTEIN BLEND (MILK PROTEIN CONCENTRATE, WHEY PROTEIN ISOLATE, MILK PROTEIN ISOLATE), YOGURT FLAVORED COATING (MALTITOL, PALM KERNEL OIL, MILK PROTEIN ISOLATE, NONFAT DRY MILK SOLIDS, NONFAT YOGURT POWDER [NONFAT DRY MILK, LACTIC ACID], SOY LECITHIN, NATURAL FLAVOR), GLYCERIN, SYRUP BLEND (RICE SYRUP, GRAPE JUICE CONCENTRATE), CHICORY ROOT FIBER, ISOMALTO-OLIGOSACCHARIDE, WATER, SUNFLOWER OIL, CALCIUM CASEINATE, NATURAL AND ARTIFICIAL FLAVOR, SUGAR, SALT, CORNSTARCH, MIXED TOCOPHEROLS, SUCRALOSE, CONFECTIONER\'S GLAZE, CARNAUBA WAX, YELLOW 5, BLUE 1, RED 3, RED 40, YELLOW 6, BLUE 2.',
  source: 'usda',
};

export type DemoScan = { clean: CleanResult; gains: GainsResult; catch: CleanFinding[] };

function scored<T extends object>(r: T | CleanUnscorable | Unscorable): r is T {
  return !('unscorable' in r);
}

/** The bar's standard scores and its three biggest deductions; null if the rules cannot score it. */
export function demoScan(rules: Rules, count = 3): DemoScan | null {
  const clean = computeClean(DEMO_PRODUCT, rules.clean);
  const gains = computeGains(DEMO_PRODUCT, rules.gains);
  if (!scored<CleanResult>(clean) || !scored<GainsResult>(gains)) return null;
  const deductions = clean.findings
    .filter((f) => f.status === 'deducts' && f.standardPoints > 0)
    .sort((a, b) => b.standardPoints - a.standardPoints);
  return { clean, gains, catch: deductions.slice(0, count) };
}

const LEVEL: Record<NonNullable<CleanFinding['level']>, string> = { low: 'Low', medium: 'Medium', high: 'High' };

/**
 * The short line under each deduction on the demo (board 2): how much, for a nutrient, or what
 * kind of ingredient it is. Short, because the card is a glance; the full Result says more.
 */
export function catchLine(finding: CleanFinding): string {
  const { rule } = finding;
  if (rule.kind !== 'ingredient') return finding.level ? `${LEVEL[finding.level]} per serving` : rule.title;
  switch (rule.group) {
    // Every additive rule is a color: dyes, and titanium dioxide, which is a white pigment.
    case 'additives':
      return /dioxide/i.test(rule.title) ? 'White color additive' : 'Artificial dye';
    case 'sweeteners':
      return 'Artificial sweetener';
    default:
      return rule.title;
  }
}

/** The verdict under the demo's score: the bad band reads as a bar would ("Not your daily bar."). */
export const DEMO_VERDICT = { good: 'Clean enough to keep.', caution: 'Fine, now and then.', bad: 'Not your daily bar.' } as const;
