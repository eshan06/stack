/**
 * Scores for a product the scan log kept, worked out again under the rules and avoid list in use
 * now. Progress, the stack and Scan history all read scores through here, so a rules change or an
 * avoid-list change redraws every past week on the next launch (plan Amendment 1, P3 A).
 */
import { computeClean, type AvoidList } from './clean';
import { computeGains, isUnscorable } from './gains';
import type { Product } from './product';
import type { Rules } from './rules';
import { computeSafety, type SafetyCard } from './safety';
import type { Mode, Scores } from './stack';
import { cleanInputFromSupplement, type SupplementLabel } from './supplement';

export type LoggedScores = Scores & {
  /** A supplement's safety checks; null for a food. */
  safety: SafetyCard | null;
};

/**
 * A food's Clean and Gains scores, or a supplement's Clean score and safety checks, from the
 * label as the log stored it. Null when the label cannot be scored at all.
 */
export function scoreLogged(mode: Mode, data: unknown, rules: Rules, avoid: AvoidList): LoggedScores | null {
  if (data === null || typeof data !== 'object') return null;
  try {
    if (mode === 'food') {
      const product = data as Product;
      const clean = computeClean(product, rules.clean, avoid);
      const gains = computeGains(product, rules.gains);
      if (isUnscorable(clean) && isUnscorable(gains)) return null;
      return {
        clean: isUnscorable(clean) ? null : clean.yourScore,
        gains: isUnscorable(gains) ? null : gains.score,
        safety: null,
      };
    }
    const label = data as SupplementLabel;
    const clean = computeClean(cleanInputFromSupplement(label), rules.clean, avoid);
    const safety = computeSafety(label, rules.safety);
    if (isUnscorable(clean) && !safety) return null;
    return { clean: isUnscorable(clean) ? null : clean.yourScore, gains: null, safety };
  } catch {
    // A label from an older app that this engine cannot read is left out, not counted as zero.
    return null;
  }
}
