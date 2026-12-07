/**
 * The weekly price re-check list: every catalog entry whose price was read by hand more than
 * recheckAfterDays (7) ago, oldest first, with the store page to open. Nothing is fetched here:
 * a person opens each page, reads the price, and updates catalog/catalog.json.
 *
 *   npm run prices:stale              # as of today
 *   npm run prices:stale -- 2027-01-15
 */
import catalogJson from '../../catalog/catalog.json';
import { parseCatalog, priceAge, staleEntries } from '../../src/core/catalog';

const parsed = parseCatalog(catalogJson);
if (!parsed.ok) {
  console.error(`catalog/catalog.json is invalid:\n${parsed.errors.join('\n')}`);
  process.exit(1);
}
const { catalog } = parsed;

const arg = process.argv[2];
if (arg !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(arg)) {
  console.error(`Give the date as YYYY-MM-DD, not "${arg}".`);
  process.exit(1);
}
const [y, m, d] = (arg ?? '').split('-').map(Number);
const today = arg ? new Date(y, m - 1, d) : new Date();

const stale = staleEntries(catalog, today);
const days = catalog.rules.recheckAfterDays;
if (stale.length === 0) {
  console.log(`All ${catalog.products.length} prices were checked in the last ${days} days.`);
} else {
  console.log(`${stale.length} of ${catalog.products.length} prices are over ${days} days old:\n`);
  for (const { entry, days: age } of stale) {
    const note = { fresh: '', old: '  (shown as old)', dropped: '  (dropped from swaps)' }[priceAge(entry.price, catalog.rules, today)];
    console.log(`${String(age).padStart(4)} days  ${entry.code}  ${entry.brand} ${entry.name}${note}`);
    console.log(`            ${entry.store.url}`);
  }
}
