/**
 * The protein-shaker mascot, drawn from the design handoff's SVG (viewBox 0 0 140 170).
 * Rules: never smiles, no arms, no cheeks, no name. The lid is sage by default and takes the
 * verdict color on result screens. Shades (black sunglasses, one brow showing) marks a swap pick.
 */
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';

import { colors } from './theme';

export type MascotFace = 'default' | 'side-eye' | 'skeptical' | 'shades';

const INK = colors.ink;
const LID_SHADOW = '#DEDCD6';
const BODY = '#F4F2EC';
const TICKS = '#C9C7C0';

const stroke = (width: number) =>
  ({ stroke: INK, strokeWidth: width, strokeLinecap: 'round', strokeLinejoin: 'round' }) as const;

function DefaultFace() {
  return (
    <>
      <Ellipse cx="56" cy="90" rx="10" ry="7" fill="#ffffff" {...stroke(4)} />
      <Circle cx="57" cy="90" r="4.2" fill={INK} />
      <Path d="M46.4 88 A10 7 0 0 1 65.6 88 Z" fill={LID_SHADOW} {...stroke(4)} />
      <Ellipse cx="84" cy="90" rx="10" ry="7" fill="#ffffff" {...stroke(4)} />
      <Circle cx="85" cy="90" r="4.2" fill={INK} />
      <Path d="M74.4 88 A10 7 0 0 1 93.6 88 Z" fill={LID_SHADOW} {...stroke(4)} />
      <Path d="M45 79 L64 81 M76 81 L95 79" fill="none" {...stroke(4)} />
      <Path d="M63 117 L79 114" fill="none" {...stroke(4)} />
    </>
  );
}

function SideEyeFace() {
  return (
    <>
      <Circle cx="56" cy="90" r="10" fill="#ffffff" {...stroke(4)} />
      <Circle cx="61" cy="92" r="4.6" fill={INK} />
      <Path d="M46.5 87 A10 10 0 0 1 65.5 87 Z" fill={LID_SHADOW} {...stroke(4)} />
      <Circle cx="84" cy="90" r="10" fill="#ffffff" {...stroke(4)} />
      <Circle cx="89" cy="92" r="4.6" fill={INK} />
      <Path d="M74.5 87 A10 10 0 0 1 93.5 87 Z" fill={LID_SHADOW} {...stroke(4)} />
      <Path d="M46 71 Q55 66 64 70 M76 76 H94" fill="none" {...stroke(4)} />
      <Path d="M63 118 L79 116" fill="none" {...stroke(4)} />
    </>
  );
}

function SkepticalFace() {
  return (
    <>
      <Circle cx="56" cy="90" r="10" fill="#ffffff" {...stroke(4)} />
      <Circle cx="57" cy="91" r="4.6" fill={INK} />
      <Circle cx="84" cy="90" r="10" fill="#ffffff" {...stroke(4)} />
      <Circle cx="85" cy="92" r="4.6" fill={INK} />
      <Path d="M74.5 87 A10 10 0 0 1 93.5 87 Z" fill={LID_SHADOW} {...stroke(4)} />
      <Path d="M45 70 Q54 62 64 68 M76 77 H94" fill="none" {...stroke(4)} />
      <Path d="M62 118 L79 114" fill="none" {...stroke(4)} />
    </>
  );
}

function ShadesFace() {
  return (
    <>
      <Path d="M40 82 H100 V88 Q100 102 86 102 H80 Q72 102 71 92 H69 Q68 102 60 102 H54 Q40 102 40 88 Z" fill={INK} />
      <Path d="M46 87 H53 M76 87 H83" stroke="#ffffff" strokeWidth={2.5} strokeLinecap="round" opacity={0.7} />
      <Path d="M80 75 Q88 70 95 73" fill="none" {...stroke(4)} />
      <Path d="M63 117 L79 114" fill="none" {...stroke(4)} />
    </>
  );
}

export function Mascot({
  width,
  face = 'default',
  lid = colors.good,
}: {
  width: number;
  face?: MascotFace;
  lid?: string;
}) {
  const height = (width * 170) / 140;
  return (
    <Svg width={width} height={height} viewBox="0 0 140 170" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Ellipse cx="70" cy="163" rx="40" ry="5" fill="rgba(0,0,0,0.35)" />
      <Rect x="56" y="8" width="28" height="18" rx="6" fill={lid} {...stroke(5)} />
      <Rect x="24" y="22" width="92" height="28" rx="10" fill={lid} {...stroke(5)} />
      <Path d="M30 50 H110 L104 140 Q103 154 88 154 H52 Q37 154 36 140 Z" fill={BODY} {...stroke(5)} />
      <Path d="M92 66 h9 M95 80 h6 M92 94 h9" stroke={TICKS} strokeWidth={3.5} strokeLinecap="round" />
      {face === 'default' && <DefaultFace />}
      {face === 'side-eye' && <SideEyeFace />}
      {face === 'skeptical' && <SkepticalFace />}
      {face === 'shades' && <ShadesFace />}
    </Svg>
  );
}
