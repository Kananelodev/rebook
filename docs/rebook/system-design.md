# Rebook: system design

## Stack (decided in D1, #1)

| Layer | Choice | Why |
|---|---|---|
| Web | React 19 + TypeScript, Vite, React Router | A component model for about 15 screens; fast dev server; static build |
| API | Node 24 `node:http` with a small router (`api/http.mjs`); TypeScript domains run with `--experimental-transform-types` | No framework to learn; domains stay framework-free and testable |
| Database | SQLite via built-in `node:sqlite`; SQL migrations in `db/migrations` | Real persistence with zero extra dependencies; one file to back up |
| Files | Local disk under `DATA_DIR/uploads` (`api/adapters/storage.ts`) | Swappable for object storage later behind the same `BlobStore` interface |
| AI | Gemini (`@google/genai`) behind `api/adapters/ai/gemini.ts` with a timeout; template fallback | Structured JSON output; the flow never depends on AI being up |
| Tests | Node test runner (unit and HTTP), Playwright (phone-sized browser) | One runner for server code; a real browser for the journey |
| Deploy | One container (`Dockerfile`); the API serves `web/dist` | Runs on any small host with a persistent volume |

## Request flow

```
browser ──(cookie rb_session, x-requested-with: rebook)──▶ api/server.mjs
   │                                                         ├─ /api/* → router → api/routes/*.mjs → api/domains/*
   │                                                         └─ else  → web/dist (SPA fallback to index.html)
   └── Vite dev server (:5173) proxies /api to :3000 in development
```

- **Sessions:** random 256-bit tokens, stored as SHA-256 hashes, sent in an `HttpOnly; SameSite=Lax` cookie (also `Secure` in production). They last 7 days. `Authorization: Bearer` also works for scripts.
- **CSRF:** every non-GET `/api` request must carry `x-requested-with: rebook`. Browsers can't add that header cross-site without a CORS preflight, which the server never grants.
- **Passwords:** scrypt (N=16384) with a per-user salt and constant-time comparison. Sign-in and sign-up are rate-limited per IP and per email.
- **Errors:** domain errors carry a `code` that `api/http.mjs` maps to an HTTP status. Unknown errors return a generic 500 and are logged.
- **CSP:** `default-src 'self'`. Fonts are self-hosted. User media is served with `sandbox` and `nosniff`.

## Domains

| Domain | Module | Key rules |
|---|---|---|
| Accounts | `accounts/accounts.ts` | Roles: creator, client, manager, cashier, learner. A business sign-up creates the business and a manager membership. Access is denied by default. Demo profiles work only with `DEMO_MODE` |
| Vault | `vault/vault.ts` | Owner-only. 5 MB per file; free tier 100 files or 50 MB per creator. SHA-256 is computed on the server. Export is JSON with base64 originals. The fingerprint proves integrity, not authorship |
| Creator Hub | `creators/hub.ts` | Publishing a portfolio item needs explicit permission and copies the original to a separate public object. Unpublishing deletes the copy. The public view never exposes Vault ids, hashes or unpublished work |
| Studio | `studio/studio.ts` | `draft → approved`; edits only while in draft. AI output is validated against a schema, and anything invalid falls back to the template. There are no price fields, so AI never sets money |
| Marketplace | `marketplace/booking.ts`, `store.ts` | `requested → accepted → delivered → approved`, with a `changes_requested` loop. Terms lock on accept, and accepting secures the simulated payment. A booking is made by a business manager (optionally with an approved brief) or by an individual client. The price always comes from the server-side service |
| Payments | `payments/settlement.mjs` | Simulated. 10% on each side; 20% of the creator's share goes to a mentor on mentored bookings; campaign bonuses are capped |
| Campaigns (add-on) | `campaigns/redemption.ts` | Single-use, expiring tokens, scoped to the cashier's own business. **State is in memory for now** |

## State machines
- Booking: requested → accepted → delivered → approved (delivered → changes_requested → delivered)
- Studio draft: draft → approved
- Portfolio item: hidden ⇄ public (going public needs permission each time)
- Token: issued → redeemed | expired

## Known gaps (next steps)
- Mentored bookings (Team Brief v2) are supported in the booking domain, but there are no UI or routes for mentor review yet.
- The cashier redemption screen and persistent campaign tokens (D7) are API-only and in memory.
- Real payments, ID verification, MFA, encryption at rest and backups belong to pilot readiness (P3, P4, P6).
