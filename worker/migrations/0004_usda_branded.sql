-- USDA FoodData Central Branded Foods from its bulk download (public domain): one row per
-- barcode, its newest record in the shape FoodData Central's search API gives (food_json), read
-- into a product on every lookup (src/core/usda.ts), so a fix to that reading applies at once.
-- `release` is the download's date. A food lookup reads this table first and asks the USDA API
-- only for a barcode the download lacks. worker/scripts/build-usda.ts writes the rows; loading a
-- newer release replaces them.
CREATE TABLE usda_branded (
  gtin TEXT PRIMARY KEY,
  fdc_id INTEGER NOT NULL,
  food_json TEXT NOT NULL,
  release TEXT NOT NULL
);
