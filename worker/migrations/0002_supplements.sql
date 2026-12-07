-- Supplement mode (milestone 3).

-- NIH DSLD labels, one per barcode, stored as DSLD gives them (public domain) and read into
-- Supplement Facts (src/core/supplement.ts) on each lookup, so a fix to that reading applies
-- without waiting for the copy to expire.
CREATE TABLE dsld_supplements (
  gtin TEXT PRIMARY KEY,
  dsld_id INTEGER NOT NULL,
  label_json TEXT NOT NULL,
  fetched_at INTEGER NOT NULL
);

-- Labels people photographed and checked, for barcodes no database has. Each is one submission:
-- the label, the date it was confirmed, and a keyed one-way hash of the sender's address (never
-- the address, no name). A label is shown to others once two different submitters agree on its
-- safety results; only the latest 20 submissions per barcode are kept.
CREATE TABLE contributed_submissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  gtin TEXT NOT NULL,
  submitter TEXT NOT NULL,
  draft_json TEXT NOT NULL,
  confirmed_on TEXT NOT NULL,
  app_version TEXT NOT NULL
);
CREATE INDEX contributed_submissions_by_gtin ON contributed_submissions (gtin, id);
