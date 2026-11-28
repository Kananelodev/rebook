-- Phase 4: the Academy. Verified, experienced creators teach free courses;
-- aspiring creators learn, submit a practical task, and earn a badge.

CREATE TABLE courses (
  id                 TEXT PRIMARY KEY,
  instructor_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title              TEXT NOT NULL,
  category           TEXT NOT NULL,
  level              TEXT NOT NULL DEFAULT 'beginner' CHECK (level IN ('beginner', 'intermediate')),
  summary            TEXT NOT NULL DEFAULT '',
  task_title         TEXT NOT NULL DEFAULT '',
  task_brief         TEXT NOT NULL DEFAULT '',
  rubric             TEXT NOT NULL DEFAULT '[]',          -- JSON array of criteria
  status             TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'in_review', 'published', 'rejected')),
  rights_declared_at TEXT,                                -- instructor confirmed they own or may use the material
  review_note        TEXT,
  reviewed_by        TEXT REFERENCES users(id),
  reviewed_at        TEXT,
  sample             INTEGER NOT NULL DEFAULT 0,          -- fictional demo course
  created_at         TEXT NOT NULL,
  updated_at         TEXT NOT NULL,
  published_at       TEXT
);
CREATE INDEX courses_instructor ON courses(instructor_id);
CREATE INDEX courses_status ON courses(status);

CREATE TABLE lessons (
  id         TEXT PRIMARY KEY,
  course_id  TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  position   INTEGER NOT NULL,
  title      TEXT NOT NULL,
  body       TEXT NOT NULL,
  media_url  TEXT NOT NULL DEFAULT ''
);
CREATE INDEX lessons_course ON lessons(course_id, position);

-- Admin-granted teaching rights (besides the automatic rule: ID verified + a completed job).
CREATE TABLE instructor_grants (
  user_id    TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  granted_by TEXT NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL
);

CREATE TABLE enrolments (
  course_id  TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  learner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (course_id, learner_id)
);
CREATE INDEX enrolments_learner ON enrolments(learner_id);

CREATE TABLE lesson_progress (
  lesson_id    TEXT NOT NULL REFERENCES lessons(id) ON DELETE CASCADE,
  learner_id   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  completed_at TEXT NOT NULL,
  PRIMARY KEY (lesson_id, learner_id)
);

-- One practical-task submission per learner per course; resubmitting after
-- "needs work" replaces the file and resets the status.
CREATE TABLE submissions (
  id             TEXT PRIMARY KEY,
  course_id      TEXT NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  learner_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  vault_asset_id TEXT NOT NULL REFERENCES vault_assets(id),
  note           TEXT NOT NULL DEFAULT '',
  status         TEXT NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'passed', 'needs_work')),
  feedback       TEXT NOT NULL DEFAULT '',
  reviewed_at    TEXT,
  created_at     TEXT NOT NULL,
  updated_at     TEXT NOT NULL,
  UNIQUE (course_id, learner_id)
);
CREATE INDEX submissions_learner ON submissions(learner_id, status);
