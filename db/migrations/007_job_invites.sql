-- Phase 3: a business invites a suggested creator to apply for its job.
CREATE TABLE job_invites (
  job_id     TEXT NOT NULL REFERENCES jobs(id) ON DELETE CASCADE,
  creator_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  invited_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL,
  PRIMARY KEY (job_id, creator_id)
);
CREATE INDEX job_invites_creator ON job_invites(creator_id);
