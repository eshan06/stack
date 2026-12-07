-- Swaps with no price yet (milestone 4).

-- Labels from USDA FoodData Central and NIH DSLD (both public domain) that a no-price swap can
-- be: current, complete and clearly a bar, powder, shake or pre-workout (src/core/candidates.ts).
-- `doc` is the candidate as the API serves it. The scores are the standard ones (no avoid list)
-- under the rules named in `scored_with`; when the rules change, the scheduled job scores every
-- row again. The phone scores what it receives once more, with its avoid list, before showing it.
-- worker/scripts/build-candidates.ts fills this table from the two databases' bulk downloads.
CREATE TABLE candidates (
  code TEXT PRIMARY KEY,
  category TEXT NOT NULL,
  protein_form TEXT,
  label_date TEXT NOT NULL,
  doc TEXT NOT NULL,
  clean INTEGER,
  gains INTEGER,
  safety_passed INTEGER,
  banned_stimulant INTEGER NOT NULL DEFAULT 0,
  scored_with TEXT NOT NULL
);
CREATE INDEX candidates_by_kind ON candidates (category, protein_form, clean DESC, gains DESC);
CREATE INDEX candidates_by_scoring ON candidates (scored_with);

-- One row per build: which downloads it read and how many candidates it kept.
CREATE TABLE candidate_builds (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  built_on TEXT NOT NULL,
  usda_release TEXT,
  dsld_release TEXT,
  candidates INTEGER NOT NULL,
  scored_with TEXT NOT NULL
);

-- What every candidate row is scored with, once all of them are. The scheduled job compares it
-- with the rules it runs, so an unchanged table costs one row read a minute.
CREATE TABLE candidate_state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  scored_with TEXT NOT NULL
);
