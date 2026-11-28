# api/domains/accounts

Identity, membership and permissions (`accounts.ts`). Roles: creator, client, manager, cashier and learner. A cashier is scoped to one business.

- Sign-up as **creator**, **business** (creates the business and a manager membership) or **client**.
- Passwords are scrypt-hashed. Sessions are random tokens stored as hashes and sent in an HttpOnly cookie.
- `requireRole` / `requireBusinessRole` deny by default; routes map `UNAUTHENTICATED` → 401 and `FORBIDDEN` → 403.
- Seeded fictional profiles (`is_demo = 1`) can be picked without a password only when `DEMO_MODE` is on.

Checks: `tests/unit/accounts/accounts.check.mjs`.
