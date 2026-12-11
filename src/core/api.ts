/**
 * The stack API's wire format, shared by the Worker (worker/) and the app.
 *
 *   GET  /v1/products/:barcode   LookupResponse
 *   GET  /v1/rules               the rules document (rules.ts), ETag derived from the document body
 *   POST /v1/reports             ReportBody, answered 201 { status: 'received' }
 *   GET  /v1/supplements/:barcode  SupplementLookupResponse
 *   POST /v1/label-text          LabelTextBody, answered LabelTextResponse
 *   POST /v1/labels              ContributeBody with a signed-in session, answered 201 { status: 'saved' };
 *                                401 signed out; 503 when the day's labels are used up or no submitter secret is set
 *
 * Every POST body is JSON, sent as application/json (anything else is answered 415).
 *
 * Pure TypeScript with no React Native imports.
 */
import type { LabelDraft } from './labelDraft';
import type { DataSource, Product } from './product';
import type { SupplementLabel } from './supplement';

export type SourceInfo = {
  id: DataSource;
  name: string;
  /** The product's page at the source. */
  url: string;
  license: string;
  licenseUrl: string;
  /** A notice the app must show with the data (Open Food Facts), or null when none is required. */
  attribution: string | null;
  /** When the record was fetched from the source, ISO 8601. */
  fetchedAt: string;
};

export type LookupResponse =
  | {
      status: 'found';
      product: Product;
      source: SourceInfo;
      /** The standard scores under the rules the API serves, worked out per request and never stored. */
      scores: { rulesVersion: string; gains: number | null; clean: number | null };
    }
  | { status: 'incomplete'; code: string; name: string | null; brand: string | null; source: SourceInfo }
  | { status: 'not-found'; code: string }
  /** Busy for `retryAfter` seconds: Open Food Facts' shared budget is used up, or (reason 'visitor') this connection looked up too much. */
  | { status: 'busy'; retryAfter: number; reason?: 'visitor' }
  | { status: 'upstream-error' };

export const REPORT_REASONS = ['wrong-product', 'wrong-data', 'disagree', 'other'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];
export const REPORT_MAX_DETAILS = 500;

export type ReportBody = {
  barcode: string;
  reason: ReportReason;
  details: string;
  appVersion: string;
  rulesVersion: string;
};

/**
 * Supplement mode. The label comes from NIH DSLD, or from a label someone photographed and
 * confirmed. The app runs the safety checks and the Clean score on it with the rules it holds.
 */
export type SupplementLookupResponse =
  | {
      status: 'found';
      label: SupplementLabel;
      /** NIH DSLD, or 'label-photo' for a label a user contributed. */
      source: { id: 'dsld' | 'label-photo'; name: string; url: string | null; license: string; fetchedAt: string };
    }
  | { status: 'not-found'; code: string }
  | { status: 'busy'; retryAfter: number; reason?: 'visitor' }
  | { status: 'upstream-error' };

/** The text the phone read from the two label photos. Only text is sent, never a photo. */
export type LabelTextBody = { panel: string; ingredients: string };

export type LabelTextResponse =
  | { status: 'read'; draft: LabelDraft }
  /** The text does not look like a Supplement Facts or Nutrition Facts panel. */
  | { status: 'unreadable' }
  | { status: 'busy'; retryAfter: number; reason?: 'visitor' }
  /** No reader is set up on this server. */
  | { status: 'reader-unavailable' }
  /** The day's label reads, shared by every user, are used up. */
  | { status: 'reader-busy' }
  | { status: 'upstream-error' };

/** A label the person checked. Saved for the next person only when it has a barcode and they are signed in. */
export type ContributeBody = { barcode: string; draft: LabelDraft; appVersion: string };
