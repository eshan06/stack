/**
 * Onboarding's drawing: the two-line "with stack vs on your own" chart (approved onboarding v2
 * board 6, commit-version board 7), drawn on a 318 wide board and scaled down on a narrower
 * phone. Still: nothing draws in.
 */
import { useWindowDimensions } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';

import { colors, fonts } from '../../ui/theme';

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
