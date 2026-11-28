# Rebook

Rebook helps independent creatives **build, protect and grow** a creative business:

1. **Creator Vault**: a private, portable archive of original work. Every file gets a server-recorded upload time and SHA-256 fingerprint, and the whole archive can be exported at any time.
2. **Creator Hub**: a public profile and portfolio that doesn't depend on any social media account. Work is published from the Vault only with explicit permission, as a separate copy.
3. **Studio AI**: production plans and per-platform captions for creators, and briefs for businesses. It uses Gemini, with an editable template when AI is unavailable.
4. **Connect**: businesses and individual clients book a service from a Creator Hub. Both sides see the same fee, scope, usage rights and deadline. The creator delivers through the Vault, and the client approves or asks for changes.
5. **Earnings**: the creator's earnings record (fee − 10% platform fee = payout), exportable as CSV, and the client's record of what they paid.

> **Payments are simulated.** No real money moves. All demo people and businesses are fictional.

Docs: [system analysis](docs/rebook/system-analysis.md) · [system design](docs/rebook/system-design.md) · [design guidelines](docs/rebook/design-guidelines.md) · [demo script](docs/rebook/demo-script.md) · [pilot proposal](docs/rebook/pilot-proposal.md)

## Quick start

Requires **Node 24+**.

```sh
npm install
npm run dev          # seeds demo data on first run, starts the API (:3000) and the web app (:5173)
```

Open <http://localhost:5173>. Create an account, or use **Demo profiles** on the sign-in page:

| Demo profile | Role |
|---|---|
| Thando Mokoena | Creator with a published Hub (`/c/thando-visuals`) |
| Naledi Khumalo | Creator (`/c/naledi-sound`) |
| Sipho Dlamini | Manager of Dlamini Car Wash (books creators, writes briefs) |
| Lerato Nkosi | Individual client |
| Car wash cashier / Other shop cashier | Campaign add-on (API only for now) |

### Studio AI

Copy `.env.example` to `.env` and set `GEMINI_API_KEY` to use Gemini. With no key, or with `AI_DISABLED=1`, Studio AI uses the editable template and shows a notice, and the rest of the flow works the same.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | API with auto-restart plus the Vite dev server |
| `npm run build` | Builds the web app into `web/dist` |
| `npm start` | Serves the API and the built app on one port (`PORT`, default 3000) |
| `npm run db:seed` | Adds the fictional demo data if it's missing (safe to re-run) |
| `npm run db:reset` | Deletes the local database and uploads, then seeds again (use between rehearsals) |
| `npm test` | Unit checks and the full HTTP journey against an in-memory database |
| `npm run test:e2e` | The core journey in a phone-sized browser (Playwright; run `npm run build` first, and `npx playwright install chromium` once) |
| `npm run typecheck` | TypeScript checks for the API and the web app |

## Deploy

```sh
docker build -t rebook .
docker run -p 3000:3000 -v rebook-data:/data -e GEMINI_API_KEY=… rebook
```

Data lives in SQLite plus files under `DATA_DIR` (`/data` in the container), so mount a persistent volume. In production (`NODE_ENV=production`), session cookies are `Secure` and demo profiles are off unless `DEMO_MODE=1`.

## Layout

| Path | Responsibility |
|---|---|
| `web/` | React + TypeScript app (Vite). `src/features/*` mirror the API domains, and `src/components` holds the design system |
| `api/server.mjs`, `api/routes/` | HTTP: sessions, CSRF check, validation and response shaping |
| `api/domains/` | Business rules: accounts, vault, creators (Hub), studio, marketplace (booking), payments (settlement), campaigns |
| `api/adapters/` | SQLite (`node:sqlite`), file storage and Gemini |
| `db/migrations`, `db/seeds` | Schema and fictional seed data |
| `tests/` | `unit`, `integration` (HTTP) and `e2e` (browser) |
