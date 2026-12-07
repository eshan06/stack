/**
 * The test and share link: stack://lookup/<barcode> looks the code up as if it had been scanned,
 * and stack://lookup/<barcode>?mode=supplement looks it up as a supplement. Both land on the
 * scanner, /scan?code= (and &mode=supplement), where the lookup starts.
 */

/**
 * The scanner path for a lookup link, or null when `url` is not one. `at` makes each link
 * opening distinct, so the same link opened twice looks the code up twice.
 */
export function lookupLinkPath(url: string, at: number = Date.now()): string | null {
  const match = /^(?:[a-z][a-z0-9+.-]*:\/\/)?\/?(?:--\/)?lookup\/([^/?#]+)\/?(?:\?([^#]*))?(?:#.*)?$/i.exec(url.trim());
  if (!match) return null;
  const code = decodeURIComponent(match[1]);
  if (!/^\d{6,14}$/.test(code)) return null;
  const supplement = new URLSearchParams(match[2] ?? '').get('mode') === 'supplement';
  return supplement ? `/scan?code=${code}&mode=supplement&at=${at}` : `/scan?code=${code}&at=${at}`;
}
