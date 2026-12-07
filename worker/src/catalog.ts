/**
 * The swap catalog this API serves: catalog/catalog.json from the repository, checked when the
 * Worker starts. A price check or a new product is an edit to that file and a deploy of this
 * Worker; the app picks it up on its next launch, with no app release. The Worker serves the
 * file as it is: it never scrapes a store or calls a retailer API.
 */
import catalogJson from '../../catalog/catalog.json';
import { parseCatalog, type Catalog } from '../../src/core/catalog';
import { fnv1a } from './rules';

function load(): Catalog {
  const parsed = parseCatalog(catalogJson);
  if (!parsed.ok) throw new Error(`catalog/catalog.json is invalid: ${parsed.errors.join('; ')}`);
  return parsed.catalog;
}

export const CATALOG: Catalog = load();

/** The catalog document as served, and its ETag. */
export const CATALOG_BODY = JSON.stringify(CATALOG);

/** Derived from the body, so any change, a price or a date, reaches apps. */
export const catalogEtag = (body: string): string => `"catalog-${fnv1a(body)}-${body.length}"`;
export const CATALOG_ETAG = catalogEtag(CATALOG_BODY);
