/**
 * The estimate's dated chart (approved M6 board 5): the stack's Clean average today and after
 * each weekly swap, over the dashed 80 line where Clean turns good. Still: nothing draws in.
 */
import { useWindowDimensions } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Stop, Text as SvgText } from 'react-native-svg';

import { bandFor } from '../../core/gains';
import { shortDate } from '../../core/plans';
import { bandColor, colors, fonts, tint } from '../../ui/theme';

const W = 318;
const H = 128;
/** The floor line; the plot runs from 16 to here. */
const BASE = 104;
/** The board's x for each point when there are four; other counts space evenly between the ends. */
const BOARD_XS = [26, 116, 206, 292];

function xsFor(n: number): number[] {
  if (n === BOARD_XS.length) return BOARD_XS;
  if (n === 1) return [BOARD_XS[0]];
  const first = BOARD_XS[0];
  const last = BOARD_XS[BOARD_XS.length - 1];
  return Array.from({ length: n }, (_, i) => Math.round(first + ((last - first) * i) / (n - 1)));
}

const band = (v: number) => bandColor[bandFor(v)];

/** `dates[0]` is today: the estimate always starts there. */
export function EstimateChart({ path, dates }: { path: number[]; dates: number[] }) {
  // The board's 318 on a 390 screen; a narrower phone scales the whole drawing down.
  const width = Math.min(W, useWindowDimensions().width - 72);
  const hi = 100;
  // 60 as on the board, lower only when a score is below it.
  const lo = Math.min(60, Math.floor((Math.min(...path) - 5) / 10) * 10);
  const y = (v: number) => Math.round((16 + ((hi - v) / (hi - lo)) * (BASE - 16)) * 10) / 10;
  const xs = xsFor(path.length);
  const pts = path.map((v, i) => [xs[i], y(v)] as const);
  const d =
    `M${pts[0][0]} ${pts[0][1]}` +
    pts
      .slice(1)
      .map(([x1, y1], i) => {
        const [x0, y0] = pts[i];
        const mid = (x0 + x1) / 2;
        return ` C${mid} ${y0} ${mid} ${y1} ${x1} ${y1}`;
      })
      .join('');
  const area = `${d} L${xs[xs.length - 1]} ${BASE} L${xs[0]} ${BASE} Z`;
  const y80 = y(80);
  const labels = dates.map((t, i) => (i === 0 ? 'Today' : shortDate(t)));
  const last = path.length - 1;

  return (
    <Svg
      width={width}
      height={(width * H) / W}
      viewBox={`0 0 ${W} ${H}`}
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Estimated stack Clean score: ${labels.map((l, i) => `${l} ${path[i]}`).join(', ')}`}
      testID="estimate-chart"
    >
      <Defs>
        {/* In user space: a flat line has no height, and a bounding-box gradient would not draw. */}
        <LinearGradient id="line" x1={xs[0]} x2={xs[last]} y1="0" y2="0" gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor={band(path[0])} />
          <Stop offset="0.45" stopColor={colors.good} />
        </LinearGradient>
        <LinearGradient id="area" x1="0" x2="0" y1="0" y2="1">
          <Stop offset="0" stopColor={colors.good} stopOpacity={0.24} />
          <Stop offset="1" stopColor={colors.good} stopOpacity={0} />
        </LinearGradient>
      </Defs>
      <Path d={`M0 ${y80} H${W}`} stroke={colors.line} strokeWidth={1.5} strokeDasharray="3 5" />
      <SvgText x={W} y={y80 - 6} textAnchor="end" fontFamily={fonts.manrope700} fontSize={11} fill={colors.chevron}>
        80
      </SvgText>
      <Path d={`M0 ${BASE} H${W}`} stroke={colors.line} strokeWidth={1.5} />
      <Path d={area} fill="url(#area)" />
      <Path d={d} fill="none" stroke="url(#line)" strokeWidth={4} strokeLinecap="round" />
      {pts.map(([x, py], i) => {
        const v = path[i];
        const first = i === 0;
        const end = i === last && i > 0;
        const col = band(v);
        return (
          <Dot key={i} x={x} y={py} v={v} col={col} first={first} end={end} label={labels[i]} />
        );
      })}
    </Svg>
  );
}

function Dot({ x, y, v, col, first, end, label }: { x: number; y: number; v: number; col: string; first: boolean; end: boolean; label: string }) {
  const strong = first || end;
  return (
    <>
      {end ? (
        <>
          <Circle cx={x} cy={y} r={11} fill={tint(colors.good, 0.22)} />
          <Circle cx={x} cy={y} r={6} fill={colors.good} stroke={colors.surface} strokeWidth={3} />
        </>
      ) : first ? (
        <Circle cx={x} cy={y} r={5} fill={col} />
      ) : (
        <Circle cx={x} cy={y} r={4.5} fill={colors.surface} stroke={col} strokeWidth={2.5} />
      )}
      {end ? null : (
        <SvgText x={x} y={y - 13} textAnchor="middle" fontFamily={fonts.manrope800} fontSize={13} fill={first ? col : colors.muted}>
          {String(v)}
        </SvgText>
      )}
      <SvgText
        x={first ? x - 8 : end ? x + 6 : x}
        y={126}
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

