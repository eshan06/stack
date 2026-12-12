/**
 * Onboarding's drawing: the stack's Clean path on the long-term screen (approved App Store fixes
 * board b01), drawn on a 318 wide board and scaled down on a narrower phone. Still: nothing draws in.
 */
import { useWindowDimensions } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Stop, Text as SvgText } from 'react-native-svg';

import { colors, fonts } from '../../ui/theme';

const W = 318;

/** The board's width inside a card with 16 on each side; a narrower phone scales the drawing down. */
function useChartWidth(): number {
  return Math.min(W, useWindowDimensions().width - 72);
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * One line through the stack's Clean score today and after each swap (board b01): straight steps
 * in Sage over a soft fill, today's point open in white, each value over its point (today and the
 * last in white, the rest muted) and each date under it. Every value is shown.
 */
export function PathChart({ points, labels, accessibilityLabel, testID }: { points: readonly number[]; labels: readonly string[]; accessibilityLabel: string; testID?: string }) {
  const width = useChartWidth();
  const h = 150;
  const [left, right, top, bottom] = [22, 296, 34, 116];
  const lo = Math.min(...points) - 6;
  const hi = Math.max(...points) + 5;
  const last = points.length - 1;
  const xs = points.map((_, i) => round1(left + ((right - left) * i) / Math.max(last, 1)));
  const ys = points.map((v) => round1(bottom - ((bottom - top) * (v - lo)) / (hi - lo)));
  const line = xs.map((x, i) => `${i === 0 ? 'M' : 'L'}${x} ${ys[i]}`).join(' ');
  const area = `${line} L${xs[last]} ${bottom} L${xs[0]} ${bottom} Z`;
  const gid = `area-${testID ?? 'path'}`;

  return (
    <Svg width={width} height={(width * h) / W} viewBox={`0 0 ${W} ${h}`} accessible accessibilityRole="image" accessibilityLabel={accessibilityLabel} testID={testID}>
      <Defs>
        <LinearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
          <Stop offset="0" stopColor={colors.good} stopOpacity={0.22} />
          <Stop offset="1" stopColor={colors.good} stopOpacity={0} />
        </LinearGradient>
      </Defs>
      <Path d={`M0 ${bottom} H${W}`} stroke={colors.line} strokeWidth={2} />
      <Path d={area} fill={`url(#${gid})`} />
      <Path d={line} fill="none" stroke={colors.good} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" />
      {xs.map((x, i) =>
        i === 0 ? (
          <Circle key={i} cx={x} cy={ys[i]} r={7} fill={colors.surface} stroke={colors.text} strokeWidth={3} />
        ) : (
          <Circle key={i} cx={x} cy={ys[i]} r={i === last ? 6 : 4.5} fill={colors.good} stroke={colors.surface} strokeWidth={2} />
        ),
      )}
      {xs.map((x, i) => (
        <SvgText
          key={`v${i}`}
          x={x}
          y={ys[i] - 14}
          textAnchor="middle"
          fontFamily={i === 0 || i === last ? fonts.manrope800 : fonts.manrope700}
          fontSize={14}
          fill={i === 0 || i === last ? colors.text : colors.muted}
        >
          {points[i]}
        </SvgText>
      ))}
      {xs.map((x, i) => (
        <SvgText
          key={`d${i}`}
          x={i === 0 ? x - 8 : i === last ? x + 8 : x}
          y={h - 8}
          textAnchor={i === 0 ? 'start' : i === last ? 'end' : 'middle'}
          fontFamily={fonts.manrope600}
          fontSize={13}
          fill={colors.muted}
        >
          {labels[i]}
        </SvgText>
      ))}
    </Svg>
  );
}
