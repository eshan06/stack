/**
 * Label photos: read on the phone, then deleted. Only the recognized text leaves the phone.
 */
import { File } from 'expo-file-system';

import { linesToText } from '../../core/ocrText';
import { recognizeText } from '../../../modules/label-text';

/** The text in one photo, in reading order; empty when nothing was found. */
export async function readPhoto(uri: string): Promise<string> {
  return linesToText(await recognizeText(uri));
}

export function deletePhotos(...uris: (string | undefined)[]): void {
  for (const uri of uris) {
    if (!uri) continue;
    try {
      const file = new File(uri);
      if (file.exists) file.delete();
    } catch (e) {
      console.warn('could not delete a label photo', e);
    }
  }
}
