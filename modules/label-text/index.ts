/**
 * Text recognition on the phone: Apple Vision on iOS, ML Kit on Android. The photo stays on
 * the phone; only the recognized lines come back.
 */
import { requireOptionalNativeModule } from 'expo';

export type TextLine = {
  text: string;
  /** Position and size as fractions of the photo, top left origin. */
  x: number;
  y: number;
  width: number;
  height: number;
  confidence: number;
};

type LabelTextNative = { recognize(uri: string): Promise<TextLine[]> };

const native = requireOptionalNativeModule<LabelTextNative>('LabelText');

/** True when this build has the module: not in Expo Go, on the web or under Jest. */
export const canReadText = native !== null;

export async function recognizeText(uri: string): Promise<TextLine[]> {
  if (!native) throw new Error('Text recognition is not in this build');
  return native.recognize(uri);
}
