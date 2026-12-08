/**
 * Instagram Stories on iOS (Meta's "Sharing to Stories" pasteboard flow). Needs this build's
 * native module and a Meta app ID; without either, callers use the system share sheet.
 */
import { requireOptionalNativeModule } from 'expo';

type StoryShareNative = {
  canShare(): Promise<boolean>;
  share(appId: string, imageUri: string, topColor: string, bottomColor: string): Promise<boolean>;
};

const native = requireOptionalNativeModule<StoryShareNative>('StoryShare');

/** True when Instagram is installed and this build can hand it an image. */
export async function canShareToStories(): Promise<boolean> {
  if (!native) return false;
  return native.canShare().catch(() => false);
}

/** Opens Instagram's Stories editor with the image as a sticker. Resolves false if it could not. */
export async function shareToStories(appId: string, imageUri: string, topColor: string, bottomColor: string): Promise<boolean> {
  if (!native) return false;
  return native.share(appId, imageUri, topColor, bottomColor);
}
