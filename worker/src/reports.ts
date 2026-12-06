/**
 * "Report a problem": barcode, reason, free text, app version and rules version. No name,
 * email, account or address is asked for or stored, and anything that looks like an email
 * address or phone number in the free text is removed before it is saved.
 */
import { REPORT_MAX_DETAILS, REPORT_REASONS, type ReportBody, type ReportReason } from '../../src/core/api';
import { normalizeBarcode } from '../../src/core/barcode';

export type Report = ReportBody;

const VERSION = /^\d+\.\d+\.\d+$/;
const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/g;
const PHONE = /\+?\d[\d\s().-]{7,}\d/g;

/** Takes contact details out of free text. Barcodes in the text are kept. */
export function redact(text: string): string {
  return text.replace(EMAIL, '[removed]').replace(PHONE, (m) => (normalizeBarcode(m.replace(/\D/g, '')) ? m : '[removed]'));
}

export function parseReport(value: unknown): { ok: true; report: Report } | { ok: false; error: string } {
  if (typeof value !== 'object' || value === null) return { ok: false, error: 'expected a JSON object' };
  const v = value as Record<string, unknown>;
  const code = typeof v.barcode === 'string' ? normalizeBarcode(v.barcode)?.code : undefined;
  if (!code) return { ok: false, error: 'barcode' };
  if (!REPORT_REASONS.includes(v.reason as ReportReason)) return { ok: false, error: 'reason' };
  const details = typeof v.details === 'string' ? v.details.trim() : '';
  if (details.length > REPORT_MAX_DETAILS) return { ok: false, error: 'details' };
  if (typeof v.appVersion !== 'string' || !VERSION.test(v.appVersion)) return { ok: false, error: 'appVersion' };
  if (typeof v.rulesVersion !== 'string' || !VERSION.test(v.rulesVersion)) return { ok: false, error: 'rulesVersion' };
  return {
    ok: true,
    report: { barcode: code, reason: v.reason as ReportReason, details: redact(details), appVersion: v.appVersion, rulesVersion: v.rulesVersion },
  };
}

export async function saveReport(db: D1Database, report: Report, now: number): Promise<void> {
  await db
    .prepare('INSERT INTO reports (created_at, barcode, reason, details, app_version, rules_version) VALUES (?1, ?2, ?3, ?4, ?5, ?6)')
    .bind(now, report.barcode, report.reason, report.details, report.appVersion, report.rulesVersion)
    .run();
}
