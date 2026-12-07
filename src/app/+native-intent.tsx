/**
 * Rewrites the test and share link stack://lookup/<barcode>[?mode=supplement] to the scanner,
 * /scan?code=<barcode>, before the router sees it. Going straight there means one screen change
 * instead of two: a stop-over screen that redirected at once started its fade, then got replaced
 * in the middle of it, and the native transition kept reporting progress to views that were
 * already gone (iOS logged "Sending `onAnimatedValueUpdate` with no listeners registered").
 */
import { lookupLinkPath } from '../core/lookupLink';

export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    return lookupLinkPath(path) ?? path;
  } catch {
    return path;
  }
}
