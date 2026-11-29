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

## Deploy (Vercel + Render)

The website is served by **Vercel**. The API, database and uploads run on **Render** with a persistent disk. Vercel forwards `/api/*` to Render, so visitors only ever see the Vercel address, and sign-in cookies stay on one domain. The Gemini key lives only on Render.

1. **Render (API):** New > Blueprint > choose this repo. `render.yaml` creates `rebook-api` (Docker, Starter plan, 1 GB disk at `/data`). When asked, paste `GEMINI_API_KEY`. On first start it loads the fictional demo data. Check `https://rebook-api.onrender.com/api/health`.
2. **Vercel (website):** import the repo and keep the defaults that `vercel.json` sets (build `npm run build`, output `web/dist`). Vercel needs no environment variables. If your Render service URL differs from `rebook-api.onrender.com`, update the `/api` rewrite in `vercel.json`.
3. **After the hackathon:** set `DEMO_MODE=0` on Render so the password-free demo profiles disappear.

| Render setting | Purpose |
|---|---|
| `GEMINI_API_KEY` | Studio AI. Without it, Studio uses the editable template |
| `DEMO_MODE` | `1` shows the fictional demo profiles |
| `TRUST_PROXY` | `1` behind Vercel/Render, so rate limits count each visitor rather than the proxy |
| `STUDIO_DRAFTS_PER_HOUR` | Per-user Studio limit, protecting the shared Gemini quota (default 20) |
| `DATA_DIR` | Where SQLite and uploads live (the Render disk, `/data`) |

You can also run the container anywhere: `docker build -t rebook . && docker run -p 3000:3000 -v rebook-data:/data -e DEMO_MODE=1 rebook`.

## Layout

| Path | Responsibility |
|---|---|
| `web/` | React + TypeScript app (Vite). `src/features/*` mirror the API domains, and `src/components` holds the design system |
| `api/server.mjs`, `api/routes/` | HTTP: sessions, CSRF check, validation and response shaping |
| `api/domains/` | Business rules: accounts, vault, creators (Hub), studio, marketplace (booking), payments (settlement), campaigns |
| `api/adapters/` | SQLite (`node:sqlite`), file storage and Gemini |
| `db/migrations`, `db/seeds` | Schema and fictional seed data |
| `tests/` | `unit`, `integration` (HTTP) and `e2e` (browser) |

### Sign in with Google

Create a Google OAuth Web application and register the frontend origin in
**Authorised JavaScript origins**. For the deployed app, use
`https://rebook-nine-phi.vercel.app`. For local development, add the exact origin
you open in the browser. The popup flow does not use a registered redirect URI.

Set `GOOGLE_CLIENT_ID` in Render's API environment or in your local `.env`.
Rebook verifies the Google credential on the API and creates its own session.
Existing email/password accounts continue signing in with their password.

### Creator onboarding and review

Get each reviewer’s `userId` from `/api/auth/me` while signed in to a regular
Rebook account. Set the comma-separated IDs in `CREATOR_REVIEWER_IDS` and set
`CREATOR_REVIEW_ENABLED=1` on the API. Creators can open the Q&A from Creator Hub.
Reviewers open `/app/review-queue`. Demo profiles cannot act as reviewers.

Creators can prepare private drafts, then request approval with a sample. Existing
public work stays accessible. When enabled, new publishing by regular creators
requires approval. Vault uploads still use the existing file and quota limits.
Reviewers can send opted-in MP4 or WebM samples to Gemini for timestamped transcript
segments, English translation and suggested flags. Reviewers make all decisions
and can review manually when Gemini is unavailable. Video samples stay private;
public portfolio items are still images.

### Hosted admin access

Demo admins are limited to development. On Render, set `REBOOK_ADMIN_IDS` to a
comma-separated list of trusted regular Rebook account IDs. Each administrator
can find their own `userId` at `/api/auth/me` after signing in. Changing the
allowlist takes effect after the service restarts. Keep public demo accounts on
fictional data.
