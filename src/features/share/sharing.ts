/**
 * Sharing the stack card. Instagram Stories needs a Meta app ID (EXPO_PUBLIC_META_APP_ID, set
 * at build time and never committed) and Instagram on the phone; without both, the card goes
 * through the system share sheet, which still lists Instagram among the apps.
 */
import { Share } from 'react-native';

import { canShareToStories, shareToStories } from '../../../modules/story-share';
import { colors } from '../../ui/theme';

/** The Meta app ID this build was made with, or null. */
export function metaAppId(): string | null {
  const id = process.env.EXPO_PUBLIC_META_APP_ID?.trim();
  return id ? id : null;
}

/** True when "Share to Stories" can open Instagram's Stories editor directly. */
export async function storiesReady(): Promise<boolean> {
  return metaAppId() !== null && (await canShareToStories());
}

/** Opens Stories with the card; falls back to the share sheet if Instagram does not open. */
export async function shareCardToStories(imageUri: string): Promise<void> {
  const appId = metaAppId();
  const opened = appId ? await shareToStories(appId, imageUri, colors.background, colors.background).catch(() => false) : false;
  if (!opened) await shareCardImage(imageUri);
}

/** The system share sheet with the card image alone. */
export async function shareCardImage(imageUri: string): Promise<void> {
  await Share.share({ url: imageUri });
}

/** The system share sheet with the card and a line to send a friend. */
export async function challengeFriend(imageUri: string, score: number): Promise<void> {
  await Share.share({ url: imageUri, message: `My stack scored ${score} on stack. Can you beat it?` });
}
