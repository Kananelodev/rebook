ALTER TABLE reports ADD COLUMN portfolio_item_id TEXT;
ALTER TABLE reports ADD COLUMN portfolio_title TEXT;
ALTER TABLE reports ADD COLUMN reported_creator_id TEXT REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE reports ADD COLUMN portfolio_sha256 TEXT;
ALTER TABLE reports ADD COLUMN evidence_url TEXT;
ALTER TABLE reports ADD COLUMN decision_note TEXT;

CREATE UNIQUE INDEX open_portfolio_report_by_reporter ON reports(reporter_id, portfolio_item_id)
  WHERE status = 'open' AND portfolio_item_id IS NOT NULL;

CREATE TABLE portfolio_publication_blocks (
  creator_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  sha256 TEXT NOT NULL,
  report_id TEXT NOT NULL,
  PRIMARY KEY (creator_id, sha256)
);
