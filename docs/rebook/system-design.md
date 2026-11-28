# Rebook — system design

> Draft. The stack is not yet chosen; record the decision here as part of D1.

## Stack
_Full stack decision still belongs to D1 (#1). What the demo uses today:_

- **API:** Node.js (22+) with TypeScript domains run via `--experimental-transform-types`; a plain `node:http` demo server in `api/routes/demo-server.mjs`. In-memory storage, reset on restart.
- **Web:** plain HTML, CSS and ES modules in `web/`, served by the demo server. No build step or framework.
  - `/` → `web/routes/index.html` (demo profile picker), `/vault` → `web/routes/vault.html`.
  - Other files are served from `/web/…`, limited to `.html`, `.js` and `.css` inside `web/`.
  - `web/lib/api.js` is the shared API client; the session token is kept in `sessionStorage`.
  - Pages are served with a strict `Content-Security-Policy` (`default-src 'self'`), so no inline scripts or third-party assets.
  - New screens: add a page under `web/routes/`, register its path in `pages` in the demo server, and put its logic in `web/features/<area>/`.
- **Tests:** Vitest (`npm test`) and Node's test runner for demo checks (`npm run test:demo`).

## Module layout
```
web/       routes, features/{accounts,vault,academy,creator-hub,marketplace,studio-ai,business}, components, lib
api/       routes, domains/{accounts,academy,creators,marketplace,campaigns,payments,studio,vault}, adapters, workers
db/        migrations, seeds
tests/     unit, integration, e2e
```

- `api/routes` validate requests and shape responses; rules live in `api/domains`.
- `api/adapters` wrap storage, AI and payments so the demo runs on fakes/fallbacks.
- `web/features/*` mirror the API domains.

## Core entities (initial)
User, Business, Membership(role), Lesson, Submission, CreatorProfile, PortfolioSample, Offer,
Brief, Booking(fee, scope, usage_rights, deadline, status), Deliverable, Campaign(bonus_cap),
RedemptionToken(expires_at, redeemed_at), Redemption, SettlementLine(simulated).

## State machines
- Booking: requested → accepted → delivered → approved (→ changes_requested → delivered)
- Brief: draft → approved
- Token: issued → redeemed | expired
