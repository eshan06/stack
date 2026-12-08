/**
 * Development builds only: stack://seed/<name> replaces the scan log with a seeded one
 * (src/data/seed.ts). The link becomes Home with a parameter, /?seed=<name>, and Home writes the
 * seed in place. No screen opens or closes for it: a stop-over screen that replaced itself with
 * Home mid-transition left the native transition reporting progress to views already gone
 * (iOS logged "Sending `onAnimatedValueUpdate` with no listeners registered").
 */

/**
 * Home's path for a seed link, or null when `url` is not one. `at` makes each opening distinct,
 * so the same link opened twice seeds twice.
 */
export function seedLinkPath(url: string, at: number = Date.now()): string | null {
  const match = /^(?:[a-z][a-z0-9+.-]*:\/\/)?\/?(?:--\/)?seed\/([a-z0-9-]+)\/?(?:[?#].*)?$/i.exec(url.trim());
  if (!match) return null;
  return `/?seed=${match[1].toLowerCase()}&at=${at}`;
}

/**
 * Which opening of a seed link Home still has to write, from its `seed` and `at` parameters:
 * the key to remember once written, or null when there is nothing (left) to do.
 */
export function pendingSeed(
  params: { seed?: string; at?: string },
  written: string | null,
  isSeedName: (name: string) => boolean,
): { name: string; key: string } | null {
  const name = params.seed;
  if (!name || !isSeedName(name)) return null;
  const key = `${name}@${params.at ?? ''}`;
  return key === written ? null : { name, key };
}
