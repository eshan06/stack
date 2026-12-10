/**
 * The Progress chart (approved boards 2a to 2d): each week's average as a point, joined while
 * weeks run on and broken at an empty week; the stack score as a dashed step line behind; guides
 * at 80 and 50, the verdict bands. A week under 3 products, or this week so far, is drawn
 * hollow. A rules change that moved this score adds a "v1.2" tick on the day the phone first
 * used it. Geometry follows the boards: 166 high, scores 40 to 100 from y 22 to 138. Opened from a
 * monthly check-in, the check-in's 4 weeks are shaded behind the points (approved M7 board 3).
 */
import type { ReactNode } from 'react';
import { Circle, Line, Path, Rect, Svg, Text as SvgText } from 'react-native-svg';

import { isFull, slotOf, valueFor, type MethodTick, type WeekPoint } from '../../core/progress';
import type { ScoreKind } from '../../core/rules';
import { addDays, shortDate, weekday, type Day } from '../../core/weeks';
import { colors, fonts } from '../../ui/theme';
import { scoreColor } from '../stack/parts';

export const CHART_HEIGHT = 166;
const X0 = 38;
const RIGHT = 24;
const Y_TOP = 22;
const Y_BOTTOM = 138;

/** "1.2.0" as people see it: "1.2". */
export function shortVersion(version: string): string {
  return version.split('.').slice(0, 2).join('.');
}

const y = (v: number) => Y_TOP + ((100 - Math.max(v, 40)) / 60) * (Y_BOTTOM - Y_TOP);
const f = (n: number) => n.toFixed(1);

/**
 * What the chart shows, said in words for VoiceOver: each week's point, oldest first, marked
 * when it is drawn hollow, then where the stack line ends and any rules change.
 */
export function chartSummary(weeks: readonly WeekPoint[], kind: ScoreKind, ticks: readonly MethodTick[]): string {
  const word = kind === 'clean' ? 'Clean' : 'Gains';
  const points = weeks.map((w) => {
    const v = valueFor(w.average, kind);
    if (v === null) return `${shortDate(w.start)} none`;
    const mark = w.current ? ' so far' : isFull(w.average, kind) ? '' : ' under 3 products';
    return `${shortDate(w.start)} ${v}${mark}`;
  });
  const last = weeks[weeks.length - 1];
  const stack = last ? valueFor(last.stack, kind) : null;
  const parts = [`${word} by week: ${points.join(', ')}.`];
  if (stack !== null) parts.push(`Stack ${stack}.`);
  for (const t of ticks) parts.push(`Rules v${shortVersion(t.version)} from ${shortDate(t.day)}.`);
  return parts.join(' ');
}

/** Which slots get a date under them: all of a short chart, else four spread across it. */
export function labelSlots(slots: number): number[] {
  if (slots <= 5) return Array.from({ length: slots }, (_, i) => i);
  const step = Math.ceil((slots - 1) / 3);
  const out = [0, step, step * 2].filter((i) => i < slots - 1 - step / 2);
  return [...out, slots - 1];
}

export function ProgressChart({
  width,
  weeks,
  slots,
  kind,
  ticks,
  shade,
}: {
  width: number;
  weeks: readonly WeekPoint[];
  slots: number;
  kind: ScoreKind;
  ticks: readonly MethodTick[];
  /** Weeks to shade, by their Sundays, with a label over them: a check-in's 4 weeks. */
  shade?: { from: Day; to: Day; label: string } | null;
}) {
  const x1 = width - RIGHT;
  const step = (x1 - X0) / (slots - 1);
  const first = weeks[0]?.start;
  if (!first) return null;
  const X = (i: number) => X0 + i * step;
  const short = weeks.length < slots;
  const out: ReactNode[] = [];

  if (shade) {
    const a = Math.max(slotOf(first, shade.from), 0);
    const b = Math.min(slotOf(first, shade.to), slots - 1);
    if (a <= b) {
      const xa = Math.max(X(a) - step / 2, 26);
      const xb = Math.min(X(b) + step / 2, width);
      out.push(
        <Rect key="shade" x={f(xa)} y={18} width={f(xb - xa)} height={124} rx={10} fill="rgba(242,241,238,0.06)" />,
        <SvgText key="shadeLabel" x={f((xa + xb) / 2)} y={12} textAnchor="middle" fill={colors.muted} fontSize={10.5} fontFamily={fonts.manrope800} letterSpacing={0.6}>
          {shade.label}
        </SvgText>,
      );
    }
  }

  for (const g of [80, 50]) {
    out.push(
      <Line key={`g${g}`} x1={26} y1={f(y(g))} x2={width} y2={f(y(g))} stroke={colors.line} strokeWidth={1.5} strokeDasharray="3 4" />,
      <SvgText key={`gl${g}`} x={0} y={f(y(g) + 4)} fill={colors.muted} fontSize={11} fontFamily={fonts.manrope700}>
        {g}
      </SvgText>,
    );
  }

  const tickXs: number[] = [];
  for (const t of ticks) {
    const x = X(slotOf(first, t.week)) + ((weekday(t.day) - 3) * step) / 7;
    tickXs.push(x);
    out.push(
      <Line key={`t${t.version}`} x1={f(x)} y1={16} x2={f(x)} y2={142} stroke="rgba(242,241,238,0.5)" strokeWidth={1.5} strokeDasharray="2 3" />,
      <Rect key={`tr${t.version}`} x={f(x - 17)} y={0} width={34} height={16} rx={8} fill={colors.text} />,
      <SvgText key={`tt${t.version}`} x={f(x)} y={11.5} textAnchor="middle" fill={colors.ink} fontSize={10.5} fontFamily={fonts.manrope800}>
        {`v${shortVersion(t.version)}`}
      </SvgText>,
    );
  }

  // The stack score, a step per week.
  let d = '';
  let prev: number | null = null;
  weeks.forEach((w, i) => {
    const v = valueFor(w.stack, kind);
    if (v === null) {
      prev = null;
      return;
    }
    const xa = prev === null ? Math.max(X(i) - step / 2, 26) : X(i) - step / 2;
    const xb = X(i) + (w.current ? Math.min(step / 2, 12) : step / 2);
    d += prev === null ? `M${f(xa)} ${f(y(v))} H${f(xb)} ` : `V${f(y(v))} H${f(xb)} `;
    prev = v;
  });
  if (d) {
    out.push(
      <Path key="stack" d={d.trim()} fill="none" stroke="rgba(242,241,238,0.5)" strokeWidth={2} strokeDasharray="5 4" strokeLinejoin="round" />,
    );
  }

  // The weekly line: only between weeks next to each other; dashed into this week.
  const points = weeks.flatMap((w, i) => {
    const v = valueFor(w.average, kind);
    return v === null ? [] : [{ i, w, v }];
  });
  points.forEach((a, k) => {
    const b = points[k + 1];
    if (!b || b.i !== a.i + 1) return;
    out.push(
      <Line
        key={`l${a.i}`}
        x1={f(X(a.i))}
        y1={f(y(a.v))}
        x2={f(X(b.i))}
        y2={f(y(b.v))}
        stroke="#8A8C92"
        strokeWidth={2}
        strokeDasharray={b.w.current ? '4 4' : undefined}
      />,
    );
  });
  for (const { i, w, v } of points) {
    const col = scoreColor(v);
    const open = w.current || !isFull(w.average, kind);
    out.push(
      open ? (
        <Circle key={`p${i}`} cx={f(X(i))} cy={f(y(v))} r={5.5} fill={colors.surface} stroke={col} strokeWidth={2.5} />
      ) : (
        <Circle key={`p${i}`} cx={f(X(i))} cy={f(y(v))} r={6} fill={col} stroke={colors.surface} strokeWidth={2.5} />
      ),
    );
    if (w.current) {
      let xx: number;
      let yy: number;
      let anchor: 'end' | 'middle';
      if (tickXs.some((tx) => Math.abs(tx - X(i)) < 26)) {
        // A tick beside this week: the label goes over the point, clear of the tick's pill and
        // of last week's point, or under it when the point is near the top.
        anchor = 'end';
        xx = X(i) + 8;
        yy = y(v) - 13 > 30 ? y(v) - 13 : y(v) + 20;
      } else {
        anchor = X(i) > width - 30 ? 'end' : 'middle';
        const sv = valueFor(w.stack, kind);
        const below = sv !== null && sv - v >= 0 && sv - v < 12;
        xx = anchor === 'end' ? X(i) + 8 : X(i);
        yy = below ? y(v) + 20 : y(v) - 13;
      }
      out.push(
        <SvgText key="sofar" x={f(xx)} y={f(yy)} textAnchor={anchor} fill={colors.muted} fontSize={11} fontFamily={fonts.manrope800}>
          so far
        </SvgText>,
      );
    }
  }

  for (const i of labelSlots(slots)) {
    const anchor = short ? 'middle' : i === 0 ? 'start' : i === slots - 1 ? 'end' : 'middle';
    const xx = anchor === 'start' ? X(i) - 6 : anchor === 'end' ? X(i) + 6 : X(i);
    out.push(
      <SvgText key={`x${i}`} x={f(xx)} y={CHART_HEIGHT - 4} textAnchor={anchor} fill={colors.muted} fontSize={11} fontFamily={fonts.manrope700}>
        {shortDate(addDays(first, 7 * i))}
      </SvgText>,
    );
  }

  return (
    <Svg width={width} height={CHART_HEIGHT} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {out}
    </Svg>
  );
}
