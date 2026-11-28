export const termsVersion = "hackathon-demo-v1";

export function createTerms(db) {
  const pending = db.prepare(`SELECT 1 FROM users WHERE id = ? AND is_demo = 0
    AND NOT EXISTS (SELECT 1 FROM terms_acceptances WHERE user_id = users.id AND version = ?)`);
  const accept = db.prepare(`INSERT INTO terms_acceptances (user_id, version, accepted_at)
    VALUES (?, ?, ?) ON CONFLICT(user_id, version) DO NOTHING`);

  return {
    requiredFor(actor) {
      return pending.get(actor.userId, termsVersion) ? termsVersion : null;
    },
    accept(actor) {
      accept.run(actor.userId, termsVersion, new Date().toISOString());
    },
  };
}
