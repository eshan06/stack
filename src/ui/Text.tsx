/**
 * Text and TextInput for every screen: React Native's own, with the cap the type scale sets for
 * the kind of text (`maxFontScale` in theme.ts), so large system text sizes grow each kind only as
 * far as its layouts hold. At the default text size nothing changes. Screens import these instead
 * of React Native's (eslint.config.js), so no text grows without a cap.
 */
import { createContext, useContext, type ComponentPropsWithRef, type ReactNode } from 'react';
import { Text as NativeText, TextInput as NativeTextInput, useWindowDimensions } from 'react-native';

import { ACCESSIBILITY_FONT_SCALE, fontScaleProps, type TextKind } from './theme';

/** Inside a picture drawn with the app's own parts, where text keeps its size as an image does. */
const InPicture = createContext(false);

/**
 * Text inside keeps its size at every system text size, as a picture's would, whatever its kind:
 * the paywall's phone draws Home with Home's own parts.
 */
export function PictureText({ children }: { children: ReactNode }) {
  return <InPicture.Provider value>{children}</InPicture.Provider>;
}

/**
 * True at the accessibility text sizes (AX1 and up), where, as in Apple's own apps, layouts that
 * set text side by side stack it instead. Never true at the default size, so a layout that
 * switches on it looks exactly as designed there.
 */
export function useAccessibilityText(): boolean {
  const inPicture = useContext(InPicture);
  const { fontScale } = useWindowDimensions();
  return !inPicture && fontScale >= ACCESSIBILITY_FONT_SCALE;
}

/** The cap comes from `kind`, never from a one-off multiplier. */
type Capped<P> = Omit<P, 'maxFontSizeMultiplier' | 'allowFontScaling'> & { kind: TextKind };

export type TextProps = Capped<ComponentPropsWithRef<typeof NativeText>> & {
  /**
   * At most this many lines at the standard text sizes, ending in "...", and every line at the
   * accessibility sizes, where a product name cut to one line would say too little. Use
   * `numberOfLines` only for a limit that holds at every size.
   */
  lines?: number;
};
export type TextInputProps = Capped<ComponentPropsWithRef<typeof NativeTextInput>>;

export function Text({ kind, lines, ...props }: TextProps) {
  const inPicture = useContext(InPicture);
  const big = useAccessibilityText();
  const limit = lines === undefined ? {} : { numberOfLines: big ? undefined : lines };
  return <NativeText {...props} {...limit} {...fontScaleProps(inPicture ? 'fixed' : kind)} />;
}

export function TextInput({ kind, ...props }: TextInputProps) {
  return <NativeTextInput {...props} {...fontScaleProps(kind)} />;
}
