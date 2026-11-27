# Rebook — system design

> Draft. The stack is not yet chosen; record the decision here as part of D1.

## Stack
_TBD in D1 (web framework, API framework, database, test runner)._

## Module layout
```
web/       routes, features/{academy,creator-hub,marketplace,studio-ai,business}, components, lib
api/       routes, domains/{accounts,academy,creators,marketplace,campaigns,payments,studio}, adapters, workers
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
