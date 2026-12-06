/**
 * The stack API's wire format, shared by the Worker (worker/) and the app.
 *
 *   GET  /v1/products/:barcode   LookupResponse
 *   GET  /v1/rules               the rules document (rules.ts), ETag derived from the document body
 *   POST /v1/reports             ReportBody, answered 201 { status: 'received' }
 *
 * Pure TypeScript with no React Native imports.
 */
import type { DataSource, Product } from './product';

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
