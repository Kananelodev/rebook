CREATE TABLE creator_reviews (
  id TEXT PRIMARY KEY,
  creator_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  answers TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending', 'approved', 'changes_requested', 'rejected')),
  decision_note TEXT NOT NULL DEFAULT '',
  analysis TEXT,
  submitted_at TEXT NOT NULL,
  decided_at TEXT,
  reviewer_id TEXT REFERENCES users(id)
);
CREATE INDEX creator_reviews_creator ON creator_reviews(creator_id, submitted_at);
CREATE UNIQUE INDEX creator_reviews_pending ON creator_reviews(creator_id) WHERE status = 'pending';
