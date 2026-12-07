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

-- Labels people photographed and checked, for barcodes no database has. Contributed by a
-- user: the date it was confirmed and the label itself, nothing about who sent it.
CREATE TABLE contributed_labels (
  gtin TEXT PRIMARY KEY,
  draft_json TEXT NOT NULL,
  confirmed_on TEXT NOT NULL,
  app_version TEXT NOT NULL
);
