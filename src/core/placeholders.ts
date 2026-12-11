/**
 * Every made-up number in the app, in one place: the plan's Clean today, which the long-term
 * screen's line also starts from, and the result's target date (approved commit-version board 14,
 * onboarding v3 board 15, App Store fixes board b01), until real numbers from the beta replace
 * them. Neither is measured.
 *
 * The values are in placeholders.json, next to this file, which the store listing's test also
 * reads (src/core/__tests__/storeListing.test.ts); this module gives them their types and says
 * what each one is. Numbers worked out from the person's own answers and the real
 * catalog (the typical products, the stack's Clean path, the swaps' prices) are real, and live
 * in src/core/estimate.ts, not here.
 *
 * The project owner chose to ship the plan's "Typical today" and the result's target date in the first
 * public release, an accepted App Review risk (README, "Placeholder numbers"); no build refuses them.
 * To replace one: put a real number elsewhere, or rewrite its screen without it, and delete it from
 * both files.
 */
import type { SwapCategory } from './catalog';
import values from './placeholders.json';

export type Placeholders = {
  /** 14: how many weeks from today the target date is, for looking or feeling the part. */
  resultTargetWeeks: number;
  /**
   * 15, the plan's "Typical today": a made-up Clean score for a typical product of each kind on the
   * shelf, averaged over the kinds with a swap. Measured medians across USDA's branded foods and
   * NIH's supplement labels (rules 1.3.0, December 2026) were bar 80, powder 92, shake 82 and
   * pre-workout 95, too close to the swaps' scores to show; these stand in for the beta. The
   * "Yours by" score beside it is real (src/core/estimate.ts). The long-term screen's line starts
   * from the same number (board b01).
   */
  planBeforeClean: Record<SwapCategory, number>;
};

export const PLACEHOLDERS: Placeholders = values;

/** The entries still here, by name. */
export const PLACEHOLDER_NAMES: readonly string[] = Object.keys(values);
