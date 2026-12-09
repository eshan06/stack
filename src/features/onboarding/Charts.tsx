/**
 * Onboarding's two drawings: the two-line "with stack vs on your own" chart (approved onboarding
 * v2 board 6) and the stack's own Clean path (board 10). Both are drawn on a 318 wide board and
 * scale down on a narrower phone. Still: nothing draws in.
 */
import { useWindowDimensions } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';

import { bandFor } from '../../core/gains';
import { shortDate } from '../../core/plans';
import { bandColor, colors, fonts } from '../../ui/theme';

const W = 318;

/** The board's width inside a card with 16 on each side; a narrower phone scales the drawing down. */
function useChartWidth(): number {
  return Math.min(W, useWindowDimensions().width - 72);
}

/** A smooth line through the points: each bend eases out of one point and into the next. */
export function smoothPath(pts: readonly (readonly [number, number])[]): string {
  return (
    `M${pts[0][0]} ${pts[0][1]}` +
    pts
      .slice(1)
      .map(([x1, y1], i) => {
        const [x0, y0] = pts[i];
        const mid = Math.round(((x0 + x1) / 2) * 10) / 10;
        return ` C${mid} ${y0} ${mid} ${y1} ${x1} ${y1}`;
      })
      .join('')
  );
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** "On your own" in Terra mixed a fifth of the way to white, as the board writes small text on the dark. */
const OWN_LABEL = '#E6997F';

/**
 * Two drawn curves from one start (board 6): with stack in Sage over a soft fill, on your own in
 * Terra, a "stack" pill over the Sage end and "On your own" by the Terra one. No values: the
 * curves are illustrations (src/core/placeholders.ts).
 */
export function TwoLineChart({
  withStack,
  onYourOwn,
  lo,
  hi,
  labels,
  ownLabelDrop = 22,
  accessibilityLabel,
  testID,
}: {
  withStack: readonly number[];
  onYourOwn: readonly number[];
  /** The values at the bottom and the top of the plot. */
  lo: number;
  hi: number;
  /** Under the left end, and under the right. */
  labels: [string, string];
  /** How far below the Terra end its label sits when that end is the lower one. */
  ownLabelDrop?: number;
  accessibilityLabel: string;
  testID?: string;
}) {
  const width = useChartWidth();
  const h = 150;
  const base = h - 30;
  const xs = [14, 84, 160, 236, 304];
  const y = (v: number) => round1(30 + ((hi - v) / (hi - lo)) * (base - 42));
  const st = withStack.map((v, i) => [xs[i], y(v)] as const);
  const own = onYourOwn.map((v, i) => [xs[i], y(v)] as const);
  const dStack = smoothPath(st);
  const area = `${dStack} L${xs[st.length - 1]} ${base} L${xs[0]} ${base} Z`;
  const [ex, ey] = st[st.length - 1];
  const [ox, oy] = own[own.length - 1];
  const ownLabelY = oy > ey ? oy + ownLabelDrop : oy - 12;
  const gid = `area-${testID ?? 'two'}`;

  return (
    <Svg width={width} height={(width * h) / W} viewBox={`0 0 ${W} ${h}`} accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel} testID={testID}>
      <Defs>
        <LinearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
          <Stop offset="0" stopColor={colors.good} stopOpacity={0.22} />
          <Stop offset="1" stopColor={colors.good} stopOpacity={0} />
        </LinearGradient>
      </Defs>
      {[Math.round(base / 3), Math.round((base * 2) / 3)].map((gy) => (
        <Path key={gy} d={`M0 ${gy} H${W}`} stroke={colors.surface2} strokeWidth={1.5} strokeDasharray="3 6" />
      ))}
      <Path d={`M0 ${base} H${W}`} stroke={colors.line} strokeWidth={1.5} />
      <Path d={area} fill={`url(#${gid})`} />
      <Path d={smoothPath(own)} fill="none" stroke={colors.bad} strokeWidth={3.5} strokeLinecap="round" />
      <Path d={dStack} fill="none" stroke={colors.good} strokeWidth={4} strokeLinecap="round" />
      <Circle cx={st[0][0]} cy={st[0][1]} r={6} fill={colors.surface} stroke={colors.text} strokeWidth={2.5} />
      <Circle cx={ox} cy={oy} r={5} fill={colors.surface} stroke={colors.bad} strokeWidth={2.5} />
      <Circle cx={ex} cy={ey} r={6.5} fill={colors.good} stroke={colors.surface} strokeWidth={3} />
      <Rect x={ex - 66} y={ey - 32} width={58} height={22} rx={11} fill={colors.good} />
      <SvgText x={ex - 37} y={ey - 17} textAnchor="middle" fontFamily={fonts.manrope800} fontSize={12} fill={colors.background}>
        stack
      </SvgText>
      <SvgText x={ox - 8} y={ownLabelY} textAnchor="end" fontFamily={fonts.manrope800} fontSize={12} fill={OWN_LABEL}>
        On your own
      </SvgText>
      <SvgText x={2} y={h - 4} fontFamily={fonts.manrope700} fontSize={12} fill={colors.muted}>
        {labels[0]}
      </SvgText>
      <SvgText x={W - 2} y={h - 4} textAnchor="end" fontFamily={fonts.manrope700} fontSize={12} fill={colors.muted}>
        {labels[1]}
      </SvgText>
    </Svg>
  );
}

/** The board's x for each point when there are four; other counts space evenly between the ends. */
const POTENTIAL_XS = [22, 112, 202, 290];

function potentialXs(n: number): number[] {
  if (n === POTENTIAL_XS.length) return POTENTIAL_XS;
  if (n === 1) return [POTENTIAL_XS[0]];
  const first = POTENTIAL_XS[0];
  const last = POTENTIAL_XS[POTENTIAL_XS.length - 1];
  return Array.from({ length: n }, (_, i) => Math.round(first + ((last - first) * i) / (n - 1)));
}

const band = (v: number) => bandColor[bandFor(v)];

/**
 * The stack's estimated Clean score today and after each weekly swap (board 10), the last point
 * a Sage check. `dates[0]` is today: the estimate always starts there.
 */
export function PotentialChart({ path, dates }: { path: readonly number[]; dates: readonly number[] }) {
  const width = useChartWidth();
  const h = 176;
  const base = 146;
  // The board's 80 to 94 for a path from 86 to 91: 6 under the lowest point, 3 over the highest.
  const lo = Math.min(...path) - 6;
  const hi = Math.max(...path) + 3;
  const xs = potentialXs(path.length);
  const pts = path.map((v, i) => [xs[i], round1(26 + ((hi - v) / (hi - lo)) * 104)] as const);
  const d = smoothPath(pts);
  const area = `${d} L${xs[xs.length - 1]} ${base} L${xs[0]} ${base} Z`;
  const labels = dates.map((t, i) => (i === 0 ? 'Today' : shortDate(t)));
  const last = path.length - 1;

  return (
    <Svg
      width={width}
      height={(width * h) / W}
      viewBox={`0 0 ${W} ${h}`}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Your stack's estimated Clean score: ${labels.map((l, i) => `${l} ${path[i]}`).join(', ')}`}
      testID="potential-chart"
    >
      <Defs>
        <LinearGradient id="potential-area" x1="0" x2="0" y1="0" y2="1">
          <Stop offset="0" stopColor={colors.good} stopOpacity={0.24} />
          <Stop offset="1" stopColor={colors.good} stopOpacity={0} />
        </LinearGradient>
      </Defs>
      <Path d={`M0 ${base} H${W}`} stroke={colors.line} strokeWidth={1.5} />
      <Path d={area} fill="url(#potential-area)" />
      <Path d={d} fill="none" stroke={colors.good} strokeWidth={4} strokeLinecap="round" />
      {pts.map(([x, y], i) => {
        const v = path[i];
        const first = i === 0;
        const end = i === last && i > 0;
        return (
          <PotentialPoint key={i} x={x} y={y} v={v} first={first} end={end} label={labels[i]} />
        );
      })}
    </Svg>
  );
}

function PotentialPoint({ x, y, v, first, end, label }: { x: number; y: number; v: number; first: boolean; end: boolean; label: string }) {
  const strong = first || end;
  return (
    <>
      {end ? (
        <>
          <Circle cx={x} cy={y} r={14} fill={colors.good} stroke={colors.surface} strokeWidth={3} />
          <Path
            d={`M${x - 5} ${y} l3.5 3.5 l6.5 -7`}
            fill="none"
            stroke={colors.background}
            strokeWidth={2.8}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <SvgText x={x} y={y - 22} textAnchor="middle" fontFamily={fonts.manrope800} fontSize={14} fill={colors.good}>
            {String(v)}
          </SvgText>
        </>
      ) : (
        <>
          <Circle cx={x} cy={y} r={first ? 6 : 5} fill={colors.surface} stroke={first ? colors.text : band(v)} strokeWidth={2.5} />
          <SvgText x={x} y={y - 14} textAnchor="middle" fontFamily={fonts.manrope800} fontSize={13} fill={first ? colors.text : colors.muted}>
            {String(v)}
          </SvgText>
        </>
      )}
      <SvgText
        x={first ? x - 10 : end ? x + 12 : x}
        y={172}
        textAnchor={first ? 'start' : end ? 'end' : 'middle'}
        fontFamily={strong ? fonts.manrope800 : fonts.manrope700}
        fontSize={12}
        fill={strong ? colors.text : colors.muted}
      >
        {label}
      </SvgText>
    </>
  );
}
