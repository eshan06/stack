/**
 * Every made-up number and claim in the app, in one place: onboarding's long-term chart and the
 * result's target date (approved commit-version boards 7 and 14) use them while the closed beta
 * runs, until real numbers from the beta replace them. None of them is measured.
 *
 * The values are in placeholders.json, next to this file, so the release-build check in
 * app.config.ts can read them without a TypeScript loader; this module gives them their types
 * and says what each one is. Numbers worked out from the person's own answers and the real
 * catalog (the typical products, the stack's Clean path, the swaps' prices) are real, and live
 * in src/core/estimate.ts, not here.
 *
 * Nothing here may ship in a public release. The release-build check (app.config.ts) and its test
 * (src/core/__tests__/placeholders.test.ts) fail an iOS Release build while any entry is still
 * here, unless the build says it is the closed beta with STACK_BETA=1 (README, "Placeholder
 * numbers"). To go public: replace each entry with a real number kept elsewhere, or rewrite its
 * screen without it, and delete it from both files, until placeholders.json is `{}`.
 */
import values from './placeholders.json';

export type Placeholders = {
  /** 7, the title: the claim the two charts under it make. */
  longTermTitle: string;
  /** 7, first chart: a stack's Clean score from month 1 to month 6, with stack. Drawn, not measured. */
  longTermWithStack: number[];
  /** 7, first chart: the same, on your own. */
  longTermOnYourOwn: number[];
  /** 7, second chart: your lifts over time, with stack. Unitless; no value is ever shown. */
  liftsWithStack: number[];
  /** 7, second chart: the same, on your own. */
  liftsOnYourOwn: number[];
  /**
   * 14: how many weeks from today the target date is, for looking or feeling the part, and how
   * many weeks of the weekly target the result counts to it.
   */
  resultTargetWeeks: number;
};

export const PLACEHOLDERS: Placeholders = values;

/** The entries still here, by name. */
export const PLACEHOLDER_NAMES: readonly string[] = Object.keys(values);
