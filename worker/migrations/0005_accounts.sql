-- Accounts (Amendment 6): an optional Sign in with Apple or Google that backs up a person's stack,
-- scan history, avoid list and settings. No email, password or name is stored: only the
-- provider's account id (`subject`), the backup, and for Apple a token to revoke the sign-in.

-- One row per account. `id` is random and is what RevenueCat knows the person by; `subject` is
-- the provider's stable id for this app. `apple_token` is Apple's refresh token, encrypted with
-- ACCOUNT_SECRET, kept only to revoke the sign-in when the account is deleted.
CREATE TABLE accounts (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL CHECK (provider IN ('apple', 'google')),
  subject TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  apple_token TEXT,
  UNIQUE (provider, subject)
);

-- A signed-in phone. Only the SHA-256 of the session token is kept, so a copy of this table
-- signs no one in. A session lasts 180 days from its last use.
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX sessions_by_account ON sessions (account_id);
CREATE INDEX sessions_by_expiry ON sessions (expires_at);

-- The backup: one row per account, made with the account at revision 0 (nothing backed up). Each
-- upload names the revision it replaces, so a phone that missed another phone's upload is told
-- to merge first instead of overwriting it. The JSON is gzipped and split into parts of at most
-- 512 KB, under D1's 2 MB limit for one row.
CREATE TABLE backups (
  account_id TEXT PRIMARY KEY,
  revision INTEGER NOT NULL,
  updated_at INTEGER,
  bytes INTEGER NOT NULL,
  parts INTEGER NOT NULL
);
CREATE TABLE backup_parts (
  account_id TEXT NOT NULL,
  part INTEGER NOT NULL,
  data BLOB NOT NULL,
  PRIMARY KEY (account_id, part)
);

-- Each sign-in's nonce, as its SHA-256, until its identity token could have expired: a token
-- is accepted once.
CREATE TABLE sign_in_nonces (
  nonce_hash TEXT PRIMARY KEY,
  expires_at INTEGER NOT NULL
);
CREATE INDEX sign_in_nonces_by_expiry ON sign_in_nonces (expires_at);

-- Apple sign-ins of deleted accounts that Apple did not confirm revoking at the time (Apple
-- unreachable). The account and its backup are already gone; the scheduled job tries again,
-- waiting longer each time, until Apple answers.
CREATE TABLE apple_revocations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  apple_token TEXT NOT NULL,
  attempts INTEGER NOT NULL,
  next_at INTEGER NOT NULL
);
CREATE INDEX apple_revocations_by_time ON apple_revocations (next_at);
