/** Inline stroke icons (24 by 24), the same paths the approved mockups use. No emoji anywhere. */
import Svg, { Path } from 'react-native-svg';

import { colors } from './theme';

const PATHS = {
  close: ['M18 6 6 18M6 6l12 12'],
  back: ['m15 18-6-6 6-6'],
  flash: ['M13 2 4 14h7l-1 8 9-12h-7l1-8z'],
  check: ['M20 6 9 17l-5-5'],
  barcode: [
    'M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2',
    'M7 8v8M10 8v8M13.5 8v8M17 8v8',
  ],
  cameraOff: [
    'M2 2l20 20',
    'M9 4h6l2 3h3a2 2 0 0 1 2 2v8.5M17.5 20H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h1.5',
    'M9.6 10.4a3 3 0 0 0 4 4',
  ],
  toggle: ['M7 7h10a5 5 0 0 1 0 10H7A5 5 0 0 1 7 7z', 'M9.2 12a2.2 2.2 0 1 1-4.4 0 2.2 2.2 0 0 1 4.4 0z'],
  box: ['M21 8 12 3 3 8l9 5 9-5z', 'M3 8v8l9 5 9-5V8', 'M12 13v8'],
  digits: ['M4 9h16M4 15h16M10 3 8 21M16 3l-2 18'],
  external: ['M15 3h6v6', 'M10 14 21 3', 'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6'],
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({
  name,
  size = 20,
  color = colors.text,
  strokeWidth = 2,
}: {
  name: IconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
}) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {PATHS[name].map((d) => (
        <Path key={d} d={d} />
      ))}
    </Svg>
  );
}
