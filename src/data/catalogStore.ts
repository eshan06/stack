/**
 * Which swap catalog the app uses. The app ships catalog/catalog.json for its first launch,
 * then fetches the current catalog from the API on every launch and keeps the last good copy
 * on the phone, the same way as the rules. A copy that fails its checks (parseCatalog) is never
 * used, and a copy older than the one the app shipped with is ignored.
 */
import catalogJson from '../../catalog/catalog.json';
import { isNewerCatalog, parseCatalog, type Catalog } from '../core/catalog';
import { fetchCatalog, type Options } from './api';
import { KEYS, readJson, writeJson } from './storage';

export type ActiveCatalog = { catalog: Catalog; etag: string | null; from: 'bundled' | 'saved' | 'api' };

function bundled(): Catalog {
  const parsed = parseCatalog(catalogJson);
  if (!parsed.ok) throw new Error(`catalog/catalog.json is invalid: ${parsed.errors.join('; ')}`);
  return parsed.catalog;
}

export const BUNDLED_CATALOG: Catalog = bundled();

type Saved = { etag: string | null; catalog: unknown };

/** The saved copy when it is good and not older than the one the app shipped with. */
export async function loadCatalog(): Promise<ActiveCatalog> {
  const saved = await readJson<Saved>(KEYS.catalog);
  const parsed = saved ? parseCatalog(saved.catalog) : null;
  if (parsed?.ok && !isNewerCatalog(BUNDLED_CATALOG, parsed.catalog)) {
    return { catalog: parsed.catalog, etag: saved!.etag, from: 'saved' };
  }
  return { catalog: BUNDLED_CATALOG, etag: null, from: 'bundled' };
}

/** Asks the API for a newer catalog; returns it (and saves it) or null to keep the current one. */
export async function refreshCatalog(current: ActiveCatalog, options: Options = {}): Promise<ActiveCatalog | null> {
  const result = await fetchCatalog(current.etag, options);
  if (result.kind !== 'new' || isNewerCatalog(BUNDLED_CATALOG, result.catalog)) return null;
  await writeJson(KEYS.catalog, { etag: result.etag, catalog: result.catalog } satisfies Saved);
  return { catalog: result.catalog, etag: result.etag, from: 'api' };
}
