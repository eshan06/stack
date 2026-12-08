/**
 * Rewrites two links before the router sees them, so neither needs a stop-over screen:
 * - the test and share link stack://lookup/<barcode>[?mode=supplement] goes to the scanner,
 *   /scan?code=<barcode>;
 * - the development seed link stack://seed/<name> goes to Home, /?seed=<name>.
 * A stop-over screen that redirected at once started its transition, then got replaced in the
 * middle of it, and the native transition kept reporting progress to views that were already
 * gone (iOS logged "Sending `onAnimatedValueUpdate` with no listeners registered").
 */
import { lookupLinkPath } from '../core/lookupLink';
import { seedLinkPath } from '../core/seedLink';
import { whenTransitionsEnd } from '../core/transitions';

/** A link that arrives while a screen transition runs is applied once it has ended. */
export async function redirectSystemPath({ path }: { path: string; initial: boolean }): Promise<string> {
  try {
    const target = lookupLinkPath(path) ?? seedLinkPath(path);
    if (target === null) return path;
    await whenTransitionsEnd();
    return target;
  } catch {
    return path;
  }
}
