/**
 * Home's numbers and words (approved M6 boards 8 and 8b, commit-version board 18), kept free of
 * React so they are tested on their own: the mascot's face and line for a stack score, this week
 * against last week, the labels read toward the weekly target, the sparkline's points, and the
 * fade at the top of the score card.
 */
import { bandFor } from '../../core/gains';
import { weekChange, type Progress } from '../../core/progress';
import { signed } from '../../ui/copy';
import type { WeeklyTarget } from '../../core/onboarding';
import type { MascotFace, MascotPose } from '../../ui/Mascot';

/**
 * How the mascot answers the stack score, band by band. Deadpan: as impressed as it gets is wide
 * eyes and "Fine."; with no score it reads down, waiting for one.
 */
export type Mood = { face: MascotFace; pose: MascotPose; word: string };

export function moodFor(clean: number | null): Mood {
  if (clean === null) return { face: 'down', pose: 'lean', word: 'Waiting.' };
  switch (bandFor(clean)) {
    case 'good':
      return { face: 'huh', pose: 'lean', word: 'Fine.' };
    case 'caution':
      return { face: 'skeptical', pose: 'tilt', word: 'Almost.' };
    default:
      return { face: 'flat', pose: 'none', word: 'Nope.' };
  }
}

/** The change line's colour: up in sage, down in terracotta, anything else muted. */
export type DeltaTone = 'up' | 'down' | 'muted';

/**
 * This week against last week, as the week card's second line opens: "+3 on last week",
 * "−4 on last week", "Level with last week". The change shows only when both weeks are full, as
 * on Progress; otherwise the line says why there is none, so a thin week never reads as a drop.
 */
export function weekDelta(progress: Progress): { text: string; tone: DeltaTone } {
  const change = weekChange(progress, 'clean');
  if (change !== null) {
    if (change === 0) return { text: 'Level with last week', tone: 'muted' };
    return { text: `${signed(change)} on last week`, tone: change > 0 ? 'up' : 'down' };
  }
  const { weeks } = progress;
  if (weeks.length < 2) return { text: 'First week', tone: 'muted' };
  if (weeks[weeks.length - 2].average.n === 0) return { text: 'No scans last week', tone: 'muted' };
  return { text: 'Too few to compare', tone: 'muted' };
}

/** The change as the week card's spoken label words it: ", up 3 on last week", or nothing. */
export function weekDeltaSpoken(progress: Progress): string {
  const change = weekChange(progress, 'clean');
  if (change === null) return '';
  if (change === 0) return ', level with last week';
  return `, ${change > 0 ? 'up' : 'down'} ${Math.abs(change)} on last week`;
}

/** How many weeks the sparkline draws. */
export const SPARK_WEEKS = 8;

/** The Clean of the last eight weeks that have one, oldest first; weeks with no scans are left out. */
export function sparkValues(progress: Progress): number[] {
  return progress.weeks.flatMap((w) => (w.average.clean === null ? [] : [w.average.clean])).slice(-SPARK_WEEKS);
}

/** Whether the sparkline's last point is this week: only when this week has a Clean score. */
export function sparkEndsThisWeek(progress: Progress): boolean {
  const current = progress.weeks[progress.weeks.length - 1];
  return !!current && current.average.clean !== null;
}

/**
 * The sparkline's points in a `width` by `height` box, as the board draws them: 4 px in from every
 * edge, and 2 points of headroom above the highest week and below the lowest so a flat run sits
 * in the middle. Fewer than two weeks make no line.
 */
export function sparkPoints(values: readonly number[], width: number, height: number): { x: number; y: number }[] {
  if (values.length < 2) return [];
  const lo = Math.min(...values) - 2;
  const hi = Math.max(...values) + 2;
  return values.map((v, i) => ({
    x: round1((i * (width - 8)) / (values.length - 1) + 4),
    y: round1(4 + ((hi - v) / (hi - lo)) * (height - 8)),
  }));
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/**
 * The band-tinted fade at the top of the score card. The board draws it at 0.20 over 130 px; at
 * 0.18 the muted "STACK SCORE" label keeps 4.5:1 on every band (tested), and the fade looks the same.
 */
export const SCORE_FADE = { alpha: 0.18, height: 130 } as const;

/** The first-run card's fade: sage from 0.14 at the top to the card colour 62% of the way down. */
export const START_FADE = { alpha: 0.14, stop: 0.62 } as const;

/** "1 Scan", "2 Scans": the count tiles' labels. */
export function countLabel(n: number, word: string): string {
  return n === 1 ? word : `${word}s`;
}

/**
 * The labels read this week against the weekly target picked in onboarding, beside THIS WEEK
 * (board 18): "0 of 5" in bold, then "labels"; for every label, the count alone. `reached` once a
 * number target is met. Null for anyone onboarded before the target was asked.
 */
export function weekTarget(read: number, target: WeeklyTarget | null): { count: string; rest: string; spoken: string; reached: boolean } | null {
  if (target === null) return null;
  if (target === 'all') {
    const rest = read === 1 ? 'label read' : 'labels read';
    return { count: String(read), rest, spoken: `${read} ${rest}`, reached: false };
  }
  return { count: `${read} of ${target}`, rest: 'labels', spoken: `${read} of ${target} labels read`, reached: read >= target };
}

/**
 * What VoiceOver says for the stack card's button: "Stack score 71 out of 100, 6 products. One
 * swap from great." With no Clean score: "No Clean score yet, 2 products."
 */
export function stackCardSpoken(clean: number | null, count: string, line: string | null): string {
  if (clean === null) return `No Clean score yet, ${count}.`;
  return `Stack score ${clean} out of 100, ${count}.${line ? ` ${line}` : ''}`;
}
