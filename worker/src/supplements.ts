/**
 * Supplement mode lookup by barcode:
 * 1. NIH DSLD: the label as DSLD gives it is cached in dsld_supplements and read into a
 *    Supplement Facts label on every lookup, so a fix to that reading applies at once.
 * 2. A label someone photographed and checked (contributed_submissions) that two different
 *    signed-in accounts agree on, for barcodes DSLD lacks. Only when DSLD answered that it lacks the
 *    barcode: when DSLD does not answer and has no earlier answer stored, the lookup says so.
 * Food mode's USDA, DSLD and Open Food Facts lookup (lookup.ts) is untouched.
 */
import type { SupplementLookupResponse } from '../../src/core/api';
import { dsldLabelPageUrl, dsldMatches, type DsldLabel } from '../../src/core/dsld';
import { draftToLabel, parseDraft } from '../../src/core/labelDraft';
import { parseDsldSupplement, type SupplementLabel } from '../../src/core/supplement';
import type { Deps } from './env';
import { confirmedSubmission } from './labels';
import { isRecentMiss, lastAnswer, lastMiss, recordMiss, searchDsld, TTL } from './sources';

const PUBLIC_DOMAIN = 'Public domain (CC0 1.0)';

/** The label to use when several DSLD labels carry this barcode: on the market, with a panel, newest. */
export function pickDsldSupplement(gtin: string, labels: DsldLabel[]): DsldLabel | null {
  const candidates = labels
    .filter((l) => dsldMatches(gtin, l))
    .sort((a, b) => {
      const rows = Number((b.ingredientRows?.length ?? 0) > 0) - Number((a.ingredientRows?.length ?? 0) > 0);
      if (rows !== 0) return rows;
      const onMarket = Number(!b.offMarket) - Number(!a.offMarket);
      if (onMarket !== 0) return onMarket;
      return (b.entryDate ?? '').localeCompare(a.entryDate ?? '');
    });
  return candidates[0] ?? null;
}

type DsldResult = { kind: 'hit'; label: SupplementLabel; id: number; fetchedAt: number } | { kind: 'miss' } | { kind: 'error' };

async function fromDsldSupplement(deps: Deps, gtin: string): Promise<DsldResult> {
  const db = deps.env.DB;
  const row = await db
    .prepare('SELECT dsld_id, label_json, fetched_at FROM dsld_supplements WHERE gtin = ?1')
    .bind(gtin)
    .first<{ dsld_id: number; label_json: string; fetched_at: number }>();
  const raw = row ? (JSON.parse(row.label_json) as Partial<DsldLabel>) : null;
  // Anything but a DSLD label (an older copy stored already read) is fetched again.
  const cached: (DsldResult & { kind: 'hit' }) | null =
    row && typeof raw?.id === 'number'
      ? { kind: 'hit', label: parseDsldSupplement(gtin, raw as DsldLabel), id: row.dsld_id, fetchedAt: row.fetched_at }
      : null;
  if (cached && deps.now() - cached.fetchedAt < TTL.dsld) return cached;
  const missedAt = await lastMiss(deps, 'dsld', gtin);
  if (isRecentMiss(deps, missedAt)) return { kind: 'miss' };

  const labels = await searchDsld(deps, gtin);
  if (!labels) return lastAnswer(cached, missedAt);
  const best = pickDsldSupplement(gtin, labels);
  if (!best) {
    await recordMiss(deps, 'dsld', gtin);
    return { kind: 'miss' };
  }
  const label = parseDsldSupplement(gtin, best);
  const now = deps.now();
  await db
    .prepare(
      'INSERT INTO dsld_supplements (gtin, dsld_id, label_json, fetched_at) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (gtin) DO UPDATE SET dsld_id = ?2, label_json = ?3, fetched_at = ?4',
    )
    .bind(gtin, best.id, JSON.stringify(best), now)
    .run();
  return { kind: 'hit', label, id: best.id, fetchedAt: now };
}

async function contributed(deps: Deps, gtin: string): Promise<SupplementLabel | null> {
  const { results } = await deps.env.DB.prepare(
    // Only submissions from accounts: one keyed by connection could be one person on two.
    "SELECT submitter, draft_json, confirmed_on FROM contributed_submissions WHERE gtin = ?1 AND submitter_kind = 'account' ORDER BY id DESC",
  )
    .bind(gtin)
    .all<{ submitter: string; draft_json: string; confirmed_on: string }>();
  const row = confirmedSubmission(gtin, results);
  if (!row) return null;
  const parsed = parseDraft(JSON.parse(row.draft_json));
  return parsed.ok ? draftToLabel(gtin, parsed.draft, row.confirmed_on) : null;
}

export async function lookupSupplement(deps: Deps, gtin: string): Promise<SupplementLookupResponse> {
  const dsld = await fromDsldSupplement(deps, gtin);
  if (dsld.kind === 'hit') {
    return {
      status: 'found',
      label: dsld.label,
      source: {
        id: 'dsld',
        name: 'NIH Dietary Supplement Label Database',
        url: dsldLabelPageUrl(dsld.id),
        license: PUBLIC_DOMAIN,
        fetchedAt: new Date(dsld.fetchedAt).toISOString(),
      },
    };
  }
  // DSLD did not answer: it might have had it, and its label would come before a photographed one.
  if (dsld.kind === 'error') return { status: 'upstream-error' };
  const own = await contributed(deps, gtin);
  if (own) {
    return {
      status: 'found',
      label: own,
      source: {
        id: 'label-photo',
        name: 'A label photo someone checked',
        url: null,
        license: 'Facts from the label, contributed by a user',
        fetchedAt: new Date(deps.now()).toISOString(),
      },
    };
  }
  return { status: 'not-found', code: gtin };
}
