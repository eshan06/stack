import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Public behavior: every system permission the app can trigger has its purpose string, so iOS
// never ends the app for a missing one. Oracle: Apple's Information Property List reference (an app
// that saves to Photos without NSPhotoLibraryAddUsageDescription is terminated) and App Review
// guideline 5.1.1 (purpose strings say plainly what the access is for). The share card goes to the
// system share sheet as an image (src/features/share/sharing.ts), whose "Save Image" saves to Photos.
// Rejects: the share sheet's Save Image crashing the app, or a vague purpose string.

const app = JSON.parse(readFileSync(join(__dirname, '../../../app.json'), 'utf8')) as {
  expo: { ios: { infoPlist: Record<string, unknown> } };
};

describe('the permission strings', () => {
  it("says why Save Image in the share sheet adds to Photos, so it can't crash the app", () => {
    expect(app.expo.ios.infoPlist.NSPhotoLibraryAddUsageDescription).toBe('Saves your stack card to Photos when you choose Save Image.');
  });
});
