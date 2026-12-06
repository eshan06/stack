-- USDA FoodData Central and NIH DSLD are public domain: their records are stored already
-- read into the app's product shape (outcome_json), one row per barcode.
CREATE TABLE usda_products (
  gtin TEXT PRIMARY KEY,
  fdc_id INTEGER NOT NULL,
  outcome_json TEXT NOT NULL,
  fetched_at INTEGER NOT NULL
);

CREATE TABLE dsld_labels (
  gtin TEXT PRIMARY KEY,
  dsld_id INTEGER NOT NULL,
  outcome_json TEXT NOT NULL,
  fetched_at INTEGER NOT NULL
);

-- Open Food Facts records live only here, exactly as fetched (status and body), with the
-- fetch time. They are never merged into the tables above, and nothing read from them,
-- scores included, is stored anywhere.
CREATE TABLE off_products (
  code TEXT PRIMARY KEY,
  http_status INTEGER NOT NULL,
  body TEXT NOT NULL,
  fetched_at INTEGER NOT NULL
);

-- Barcodes a source did not have, so a miss is not asked for again every scan.
CREATE TABLE source_misses (
  source TEXT NOT NULL,
  gtin TEXT NOT NULL,
  checked_at INTEGER NOT NULL,
  PRIMARY KEY (source, gtin)
);

-- One row per upstream read, for budgets shared by every user (Open Food Facts: 15 a minute).
CREATE TABLE upstream_reads (
  source TEXT NOT NULL,
  at INTEGER NOT NULL
);
CREATE INDEX upstream_reads_by_time ON upstream_reads (source, at);

-- "Report a problem". No name, email, account or address: only what the app sends.
CREATE TABLE reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  created_at INTEGER NOT NULL,
  barcode TEXT NOT NULL,
  reason TEXT NOT NULL CHECK (reason IN ('wrong-product', 'wrong-data', 'disagree', 'other')),
  details TEXT NOT NULL,
  app_version TEXT NOT NULL,
  rules_version TEXT NOT NULL
);
