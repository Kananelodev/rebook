-- Rebook MVP schema. Amounts are integer cents; times are ISO 8601 strings
-- unless a column name ends in _ms (epoch milliseconds).

CREATE TABLE users (
  id            TEXT PRIMARY KEY,
  email         TEXT UNIQUE COLLATE NOCASE,
  password_hash TEXT,
  display_name  TEXT NOT NULL,
  roles         TEXT NOT NULL,              -- JSON array of roles
  is_demo       INTEGER NOT NULL DEFAULT 0, -- fictional seeded profile (picker only)
  created_at    TEXT NOT NULL
);

CREATE TABLE businesses (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE memberships (
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  business_id TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  role        TEXT NOT NULL CHECK (role IN ('manager', 'cashier')),
  PRIMARY KEY (user_id, business_id, role)
);

CREATE TABLE sessions (
  token_hash    TEXT PRIMARY KEY,
  user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at_ms INTEGER NOT NULL
);
CREATE INDEX sessions_user ON sessions(user_id);

CREATE TABLE vault_assets (
  id              TEXT PRIMARY KEY,
  owner_id        TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  filename        TEXT NOT NULL,
  size_bytes      INTEGER NOT NULL,
  sha256          TEXT NOT NULL,
  uploaded_at     TEXT NOT NULL,
  project         TEXT,
  version         TEXT,
  publication_url TEXT,
  booking_id      TEXT                      -- set when the file was delivered for a booking
);
CREATE INDEX vault_assets_owner ON vault_assets(owner_id);

CREATE TABLE creator_profiles (
  user_id      TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  handle       TEXT NOT NULL UNIQUE COLLATE NOCASE,
  display_name TEXT NOT NULL,
  discipline   TEXT NOT NULL DEFAULT '',
  location     TEXT NOT NULL DEFAULT '',
  bio          TEXT NOT NULL DEFAULT '',
  links        TEXT NOT NULL DEFAULT '[]',  -- JSON [{label, url}]
  published    INTEGER NOT NULL DEFAULT 0,
  updated_at   TEXT NOT NULL
);

CREATE TABLE portfolio_items (
  id                      TEXT PRIMARY KEY,
  creator_id              TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  vault_asset_id          TEXT NOT NULL REFERENCES vault_assets(id),
  title                   TEXT NOT NULL,
  caption                 TEXT NOT NULL DEFAULT '',
  content_type            TEXT NOT NULL,
  published               INTEGER NOT NULL DEFAULT 0,
  permission_confirmed_at TEXT,             -- explicit publish permission
  position                INTEGER NOT NULL DEFAULT 0,
  created_at              TEXT NOT NULL
);
CREATE INDEX portfolio_items_creator ON portfolio_items(creator_id);

CREATE TABLE services (
  id              TEXT PRIMARY KEY,
  creator_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title           TEXT NOT NULL,
  description     TEXT NOT NULL DEFAULT '',
  price_cents     INTEGER NOT NULL CHECK (price_cents > 0),
  currency        TEXT NOT NULL DEFAULT 'ZAR',
  deliverables    TEXT NOT NULL,
  usage_rights    TEXT NOT NULL,
  turnaround_days INTEGER NOT NULL DEFAULT 7,
  published       INTEGER NOT NULL DEFAULT 0,
  created_at      TEXT NOT NULL
);
CREATE INDEX services_creator ON services(creator_id);

CREATE TABLE studio_drafts (
  id          TEXT PRIMARY KEY,
  owner_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  business_id TEXT REFERENCES businesses(id),
  kind        TEXT NOT NULL CHECK (kind IN ('production_plan', 'brief')),
  status      TEXT NOT NULL CHECK (status IN ('draft', 'approved')),
  source      TEXT NOT NULL CHECK (source IN ('ai', 'template')),
  notice      TEXT,
  input       TEXT NOT NULL,                -- JSON
  content     TEXT NOT NULL,                -- JSON
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL,
  approved_at TEXT
);
CREATE INDEX studio_drafts_owner ON studio_drafts(owner_id);

CREATE TABLE bookings (
  id          TEXT PRIMARY KEY,
  creator_id  TEXT NOT NULL REFERENCES users(id),
  business_id TEXT REFERENCES businesses(id),
  client_id   TEXT REFERENCES users(id),
  service_id  TEXT,
  status      TEXT NOT NULL,
  doc         TEXT NOT NULL,                -- JSON of the domain Booking
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);
CREATE INDEX bookings_creator ON bookings(creator_id);
CREATE INDEX bookings_business ON bookings(business_id);
CREATE INDEX bookings_client ON bookings(client_id);
