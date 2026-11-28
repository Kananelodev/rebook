-- Trust and verification: contact checks, identity and business verification
-- reviewed by a Rebook admin, and reports. Identity documents are deleted after
-- the decision; only their SHA-256 fingerprints are kept (POPIA minimisation).

ALTER TABLE users ADD COLUMN phone TEXT;
ALTER TABLE users ADD COLUMN email_verified_at TEXT;
ALTER TABLE users ADD COLUMN phone_verified_at TEXT;

-- One active code per user and channel; codes are stored hashed.
CREATE TABLE contact_codes (
  user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  channel       TEXT NOT NULL CHECK (channel IN ('email', 'phone')),
  target        TEXT NOT NULL,
  code_hash     TEXT NOT NULL,
  expires_at_ms INTEGER NOT NULL,
  attempts      INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, channel)
);

CREATE TABLE verifications (
  id              TEXT PRIMARY KEY,
  kind            TEXT NOT NULL CHECK (kind IN ('person', 'business')),
  user_id         TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  business_id     TEXT REFERENCES businesses(id) ON DELETE CASCADE,
  status          TEXT NOT NULL CHECK (status IN ('collecting', 'pending', 'approved', 'rejected')),
  details         TEXT NOT NULL,          -- JSON: legal name, masked ID / CIPC number, registered name
  consent_at      TEXT NOT NULL,
  document_hashes TEXT NOT NULL DEFAULT '{}', -- JSON {kind: sha256}, kept after documents are deleted
  created_at      TEXT NOT NULL,
  submitted_at    TEXT,
  decided_at      TEXT,
  decided_by      TEXT REFERENCES users(id),
  reason          TEXT
);
CREATE INDEX verifications_user ON verifications(user_id);
CREATE INDEX verifications_status ON verifications(status);

-- Private documents awaiting review. Rows and blobs are removed on decision.
CREATE TABLE verification_documents (
  verification_id TEXT NOT NULL REFERENCES verifications(id) ON DELETE CASCADE,
  kind            TEXT NOT NULL CHECK (kind IN ('id_document', 'selfie', 'business_proof')),
  blob_key        TEXT NOT NULL,
  sha256          TEXT NOT NULL,
  content_type    TEXT NOT NULL,
  PRIMARY KEY (verification_id, kind)
);

CREATE TABLE reports (
  id          TEXT PRIMARY KEY,
  reporter_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  handle      TEXT NOT NULL,
  reason      TEXT NOT NULL,
  details     TEXT NOT NULL DEFAULT '',
  status      TEXT NOT NULL CHECK (status IN ('open', 'resolved')),
  outcome     TEXT,
  created_at  TEXT NOT NULL,
  resolved_at TEXT,
  resolved_by TEXT REFERENCES users(id)
);
CREATE INDEX reports_status ON reports(status);
