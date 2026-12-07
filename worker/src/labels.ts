/**
 * Label photos: POST /v1/label-text sorts the text a phone read from two label photos into
 * fields, and POST /v1/labels saves a label the person checked, for the next person who scans
 * that barcode. Only text ever arrives, never a photo. Saved labels carry the date and app
 * version, nothing about who sent them, and contact details typed into them are removed.
 */
import type { ContributeBody, LabelTextBody, LabelTextResponse } from '../../src/core/api';
import { normalizeBarcode } from '../../src/core/barcode';
import { DRAFT_LIMITS, parseDraft, type LabelDraft } from '../../src/core/labelDraft';
import type { Deps } from './env';
import { fixtureReader, openAiReader, type LabelReader } from './labelReader';
import northfield from './fixtures/northfield-label.json';
import { redact } from './reports';

const VERSION = /^\d+\.\d+\.\d+$/;

export function readerFor(deps: Deps): LabelReader | null {
  if (deps.reader) return deps.reader;
  if (deps.env.LABEL_READER === 'fixture') {
    const draft = parseDraft(northfield);
    return draft.ok ? fixtureReader(draft.draft) : null;
  }
  const key = deps.env.OPENAI_API_KEY;
  if (!key) return null;
  return openAiReader({ apiKey: key, model: deps.env.OPENAI_MODEL, fetch: deps.fetch });
}

export function parseLabelText(value: unknown): LabelTextBody | null {
  if (typeof value !== 'object' || value === null) return null;
  const { panel, ingredients } = value as Record<string, unknown>;
  if (typeof panel !== 'string' || typeof ingredients !== 'string') return null;
  if (panel.length > DRAFT_LIMITS.textChars || ingredients.length > DRAFT_LIMITS.textChars) return null;
  if (panel.trim() === '') return null;
  return { panel, ingredients };
}

export async function readLabel(deps: Deps, body: LabelTextBody): Promise<{ status: number; body: LabelTextResponse }> {
  const reader = readerFor(deps);
  if (!reader) return { status: 503, body: { status: 'reader-unavailable' } };
  const outcome = await reader.read(body);
  if (outcome.kind === 'error') {
    console.log(JSON.stringify({ event: 'label-read-failed', reason: outcome.reason }));
    return { status: 502, body: { status: 'upstream-error' } };
  }
  // Token counts only, to keep an eye on cost; never the label text.
  console.log(JSON.stringify({ event: 'label-read', model: deps.env.OPENAI_MODEL, ...outcome.usage }));
  if (outcome.kind === 'unreadable') return { status: 422, body: { status: 'unreadable' } };
  return { status: 200, body: { status: 'read', draft: outcome.draft } };
}

function scrub(draft: LabelDraft): LabelDraft {
  const r = (t: string | null) => (t === null ? null : redact(t));
  return {
    ...draft,
    name: r(draft.name),
    brand: r(draft.brand),
    otherIngredients: r(draft.otherIngredients),
    statements: draft.statements.map(redact),
    rows: draft.rows.map((row) => ({ ...row, name: redact(row.name), members: row.members.map((m) => ({ ...m, name: redact(m.name) })) })),
    // What the reader was unsure of is for the person checking, not for the next one.
    unsure: [],
  };
}

export function parseContribution(value: unknown): { ok: true; gtin: string; draft: LabelDraft; appVersion: string } | { ok: false; error: string } {
  if (typeof value !== 'object' || value === null) return { ok: false, error: 'body' };
  const v = value as Partial<Record<keyof ContributeBody, unknown>>;
  const code = typeof v.barcode === 'string' ? normalizeBarcode(v.barcode) : null;
  if (!code) return { ok: false, error: 'barcode' };
  if (typeof v.appVersion !== 'string' || !VERSION.test(v.appVersion)) return { ok: false, error: 'appVersion' };
  const draft = parseDraft(v.draft);
  if (!draft.ok) return { ok: false, error: `draft.${draft.error}` };
  if (draft.draft.rows.length === 0) return { ok: false, error: 'draft.rows' };
  return { ok: true, gtin: code.code, draft: scrub(draft.draft), appVersion: v.appVersion };
}

/** Saves a checked label. The first one for a barcode stays: a later one never replaces it. */
export async function saveContribution(deps: Deps, gtin: string, draft: LabelDraft, appVersion: string): Promise<boolean> {
  const today = new Date(deps.now()).toISOString().slice(0, 10);
  const res = await deps.env.DB.prepare(
    'INSERT INTO contributed_labels (gtin, draft_json, confirmed_on, app_version) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (gtin) DO NOTHING',
  )
    .bind(gtin, JSON.stringify(draft), today, appVersion)
    .run();
  return (res.meta.changes ?? 0) > 0;
}
