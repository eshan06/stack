/**
 * Every made-up number and claim in the app, in one place: onboarding's proof screens (approved
 * onboarding v2 boards 6, 8, 10 and 13) use them while the closed beta runs, until real numbers
 * from the beta replace them. None of them is measured.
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
  /** 6, the title: the claim the two charts under it make. */
  longTermTitle: string;
  /** 6, first chart: a stack's Clean score from month 1 to month 6, with stack. Drawn, not measured. */
  longTermWithStack: number[];
  /** 6, first chart: the same, on your own. */
  longTermOnYourOwn: number[];
  /** 6, second chart: your lifts over time, with stack. Unitless; no value is ever shown. */
  liftsWithStack: number[];
  /** 6, second chart: the same, on your own. */
  liftsOnYourOwn: number[];
  /** 8, the title. */
  versusTitle: string;
  /** 8, the bars: "1x" on your own against this many with stack. */
  swapMultiplier: number;
  /** 8, the line under the bars, with its user count. */
  versusNote: string;
  /** 10, the share at the start of the claim under the chart, drawn in Sage: "7 in 10". */
  firstWeekShare: string;
  /** 10, the rest of that claim. */
  firstWeekClaim: string;
  /** 13: how many weeks from today the target date is, for looking or feeling the part. */
  resultTargetWeeks: number;
};

export const PLACEHOLDERS: Placeholders = values;

/** The entries still here, by name. */
export const PLACEHOLDER_NAMES: readonly string[] = Object.keys(values);
