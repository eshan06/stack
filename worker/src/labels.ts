/**
 * Label photos: POST /v1/label-text sorts the text a phone read from two label photos into
 * fields, and POST /v1/labels saves a label the person checked, for the next person who scans
 * that barcode. Only text ever arrives, never a photo. Saved labels carry the date and app
 * version, and contact details typed into them are removed.
 *
 * A saved label is kept as a submission, and others are shown it only once two separate
 * submitters agree on its safety results (caffeine, hidden blends, banned stimulants). A
 * submitter is a keyed one-way hash of the connection's address: the address itself is never
 * stored, and there are no names or accounts.
 */
import type { ContributeBody, LabelTextBody, LabelTextResponse } from '../../src/core/api';
import { normalizeBarcode } from '../../src/core/barcode';
import { DRAFT_LIMITS, draftToLabel, parseDraft, type LabelDraft } from '../../src/core/labelDraft';
import { computeSafety } from '../../src/core/safety';
import type { Deps } from './env';
import { fixtureReader, openAiReader, type LabelReader } from './labelReader';
import northfield from './fixtures/northfield-label.json';
import { redact } from './reports';
import { RULES } from './rules';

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
    servingLabel: r(draft.servingLabel),
    otherIngredients: r(draft.otherIngredients),
    statements: draft.statements.map(redact),
    rows: draft.rows.map((row) => ({
      ...row,
      name: redact(row.name),
      unit: r(row.unit),
      members: row.members.map((m) => ({ ...m, name: redact(m.name), unit: r(m.unit) })),
    })),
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

/** The most submissions kept for one barcode; older ones are dropped. */
export const KEPT_SUBMISSIONS = 20;

async function submitterOf(secret: string, ip: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(ip)));
  return [...mac].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** What two submitters must agree on: caffeine per serving, the blend check and the banned-stimulant check. */
function safetySignature(gtin: string, draft: LabelDraft): string | null {
  const card = computeSafety(draftToLabel(gtin, draft, '1970-01-01'), RULES.safety);
  if (!card) return null;
  const status = (id: string) => card.checks.find((c) => c.id === id)?.status;
  const meter = card.checks.find((c) => c.id === 'caffeine')?.meter;
  return JSON.stringify([meter ? [meter.mg, meter.unknown] : null, status('blend'), status('stimulants')]);
}

export type Submission = { submitter: string; draft_json: string; confirmed_on: string };

/**
 * The label to show others: the newest submission that an older one from a different submitter
 * agrees with. `rows` is newest first. Nothing is shown until such a pair exists.
 */
export function confirmedSubmission(gtin: string, rows: Submission[]): Submission | null {
  const signatures = rows.map((row) => {
    const parsed = parseDraft(JSON.parse(row.draft_json));
    return parsed.ok ? safetySignature(gtin, parsed.draft) : null;
  });
  for (let i = 0; i < rows.length; i++) {
    if (signatures[i] === null) continue;
    for (let j = i + 1; j < rows.length; j++) {
      if (signatures[j] === signatures[i] && rows[j].submitter !== rows[i].submitter) return rows[i];
    }
  }
  return null;
}

/** Stores a checked label as one submission. Returns false when this server cannot tell submitters apart. */
export async function saveContribution(deps: Deps, gtin: string, draft: LabelDraft, appVersion: string, ip: string): Promise<boolean> {
  const secret = deps.env.SUBMITTER_SECRET;
  if (!secret) return false;
  const today = new Date(deps.now()).toISOString().slice(0, 10);
  const db = deps.env.DB;
  await db.batch([
    db
      .prepare('INSERT INTO contributed_submissions (gtin, submitter, draft_json, confirmed_on, app_version) VALUES (?1, ?2, ?3, ?4, ?5)')
      .bind(gtin, await submitterOf(secret, ip), JSON.stringify(draft), today, appVersion),
    db
      .prepare(
        'DELETE FROM contributed_submissions WHERE gtin = ?1 AND id NOT IN (SELECT id FROM contributed_submissions WHERE gtin = ?1 ORDER BY id DESC LIMIT ?2)',
      )
      .bind(gtin, KEPT_SUBMISSIONS),
  ]);
  return true;
}
