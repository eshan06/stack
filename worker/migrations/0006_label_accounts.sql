-- Checked labels are now sent by signed-in accounts (worker/src/labels.ts): the submitter is a
-- keyed one-way hash of the account ID, never the ID itself. Submissions stored before this
-- were keyed by the sender's connection, which one person with two connections could pass for
-- two people, so they no longer count toward the two that must agree before a label is shown.
-- They stay until newer submissions for their barcode push them out.
ALTER TABLE contributed_submissions ADD COLUMN submitter_kind TEXT NOT NULL DEFAULT 'connection'
  CHECK (submitter_kind IN ('connection', 'account'));
