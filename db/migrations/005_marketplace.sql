-- Marketplace core: categories and provinces for discovery, job posts that
-- verified creators apply to, and reviews after approved bookings.

ALTER TABLE creator_profiles ADD COLUMN category TEXT NOT NULL DEFAULT '';
ALTER TABLE creator_profiles ADD COLUMN province TEXT NOT NULL DEFAULT '';
ALTER TABLE services ADD COLUMN category TEXT NOT NULL DEFAULT '';

CREATE TABLE jobs (
  id            TEXT PRIMARY KEY,
  business_id   TEXT NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  created_by    TEXT NOT NULL REFERENCES users(id),
  title         TEXT NOT NULL,
  category      TEXT NOT NULL,
  description   TEXT NOT NULL,
  brief_id      TEXT,
  budget_cents  INTEGER NOT NULL CHECK (budget_cents > 0),
  deadline      TEXT NOT NULL,             -- YYYY-MM-DD
  location      TEXT NOT NULL DEFAULT '',
  province      TEXT NOT NULL DEFAULT '',
  deliverables  TEXT NOT NULL,
  usage_rights  TEXT NOT NULL,
  status        TEXT NOT NULL CHECK (status IN ('open', 'hired', 'closed')),
  booking_id    TEXT,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);
CREATE INDEX jobs_status ON jobs(status, category);
CREATE INDEX jobs_business ON jobs(business_id);

CREATE TABLE job_applications (
  id            TEXT PRIMARY KEY,
  job_id        TEXT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  creator_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  note          TEXT NOT NULL,
  quote_cents   INTEGER NOT NULL CHECK (quote_cents > 0),
  portfolio     TEXT NOT NULL DEFAULT '[]', -- JSON array of portfolio item ids
  status        TEXT NOT NULL CHECK (status IN ('submitted', 'shortlisted', 'hired', 'declined', 'withdrawn')),
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL,
  UNIQUE (job_id, creator_id)
);
CREATE INDEX job_applications_creator ON job_applications(creator_id);

CREATE TABLE reviews (
  booking_id   TEXT PRIMARY KEY REFERENCES bookings(id) ON DELETE CASCADE,
  creator_id   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  reviewer_id  TEXT NOT NULL REFERENCES users(id),
  rating       INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment      TEXT NOT NULL DEFAULT '',
  reply        TEXT,
  created_at   TEXT NOT NULL,
  replied_at   TEXT
);
CREATE INDEX reviews_creator ON reviews(creator_id);
