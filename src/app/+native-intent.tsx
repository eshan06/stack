/**
 * Rewrites links before the router sees them, so none needs a stop-over screen:
 * - the test and share link stack://lookup/<barcode>[?mode=supplement] goes to the scanner,
 *   /scan?code=<barcode>;
 * - the development seed link stack://seed/<name> goes to Home, /?seed=<name>;
 * - the development link stack://dev/<pass> sets a stand-in subscription status
 *   (src/data/devPass.ts) and goes to the first screen of what the gate opens;
 * - the development link stack://dev/account/<name> sets who the local test mode signs in as
 *   (src/data/account/testProvider.ts).
 * A stop-over screen that redirected at once started its transition, then got replaced in the
 * middle of it, and the native transition kept reporting progress to views that were already
 * gone (iOS logged "Sending `onAnimatedValueUpdate` with no listeners registered"). For the same
 * reason a link never asks for a screen the drawn gate hides (src/ui/drawnGate.ts): it picks its
 * screen when it runs, from that gate, and a gate the pass changes arrives on its own, once the
 * screens are still (src/ui/RootStack.tsx).
 */
import { lookupLinkPath } from '../core/lookupLink';
import { seedLinkPath } from '../core/seedLink';
import { whenIdle } from '../core/transitions';
import { applyDevPass, devPassFromPath } from '../data/devPass';
import { drawnGate, homeOf } from '../ui/drawnGate';

/** `target` if the drawn gate shows it (it is in the app), or the first screen of what that gate opens. */
function shown(target: string): string {
  const gate = drawnGate();
  return gate === null || gate === 'open' ? target : homeOf(gate);
}

/** A link that arrives while a screen transition runs is applied once it has ended. */
export async function redirectSystemPath({ path }: { path: string; initial: boolean }): Promise<string> {
  try {
    if (__DEV__) {
      // Required here, not imported, so a release build leaves the test mode out entirely.
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { setTestPerson, testPersonFromPath } = require('../data/account/testProvider') as typeof import('../data/account/testProvider');
      const person = testPersonFromPath(path);
      if (person) {
        await setTestPerson(person);
        return await whenIdle(() => shown('/'));
      }
      const pass = devPassFromPath(path);
      if (pass) {
        await applyDevPass(pass);
        return await whenIdle(() => shown('/'));
      }
    }
    const target = lookupLinkPath(path) ?? seedLinkPath(path);
    if (target === null) return path;
    return await whenIdle(() => shown(target));
  } catch {
    return path;
  }
}
