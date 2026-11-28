# Rebook

Team FORGE hackathon build: Academy → Creator storefront → SMME booking → in-store redemption → simulated payout.

- Analysis: [`docs/rebook/system-analysis.md`](docs/rebook/system-analysis.md)
- Design & layout: [`docs/rebook/system-design.md`](docs/rebook/system-design.md)
- Pilot proposal (P5): [`docs/rebook/pilot-proposal.md`](docs/rebook/pilot-proposal.md)

## Layout
| Path | Responsibility |
|---|---|
| `web/` | Front end: routes, feature modules, shared components, API client |
| `api/` | Back end: routes, domain logic, adapters (storage/AI/payments), workers |
| `db/` | Migrations and fictional seed data |
| `tests/` | Unit, integration and end-to-end demo journey |

## Setup
_Stack and setup steps are being decided in the "Verify the stack and make the demo runnable" issue._

All demo data is fictional and all payouts are simulated.

## Run the integrated car-wash demo API

With Node 24, run `npm run demo` and use `http://127.0.0.1:3000`.
This is a local, in-memory API for fictional data. Restarting resets the demo.
Use `npm run test:demo` to run the domain checks and replay the complete HTTP flow.

| Action | Request |
|---|---|
| List demo profiles | `GET /demo/profiles` |
| Sign in | `POST /demo/sessions` with `{ "userId": "demo-dlamini" }` |
| Request the demo booking | `POST /demo/bookings` as manager with `deadline` in YYYY-MM-DD |
| Accept and review the shoot plan | `POST /demo/bookings/:id/accept` as Thando, then `/approve-plan` as Naledi |
| Review and deliver | `POST /demo/bookings/:id/review-work` as Naledi, then `/deliver` as Thando, with the same immutable `fileRef` |
| Approve and activate | `POST /demo/bookings/:id/approve`, then `/campaign`, as manager |
| Issue and show a shopper token | `POST /demo/campaigns/:id/tokens`, then `/shown` with `token` |
| Confirm purchase | `POST /demo/campaigns/:id/confirm` with `token` and positive `saleCents` as the car-wash cashier |
| View results | `GET /demo/campaigns/:id/results` as manager |

For role-specific requests, send the session token as `Authorization: Bearer <token>`.
The result includes the redemption ID, sale amount and bonus fields for D8.
The demo uses the production lane with zero bonus, and shows the brief's
unsponsored mentor share as part of simulated settlement. It requires no live
payment provider. The Creator Vault is the first screen with a browser UI (below).

### Creator Vault demo (#19)

Run `npm run demo`, open <http://127.0.0.1:3000> in a browser, and choose **Thando** (creator).
The Vault page lets the creator:

- upload an original (up to 5 MiB) with an optional project, version and publication link
- see each file's server-recorded upload time and SHA-256 fingerprint
- download the original bytes, or export the whole archive as one JSON file
- check any local file against their Vault (the fingerprint is calculated in the browser)

Sign in as **Naledi** to confirm one creator cannot see another's files.

| Action | Request |
|---|---|
| Upload original | `POST /demo/vault/assets?filename=original.png[&project=…&version=…&publicationUrl=https://…]` with `Content-Type: application/octet-stream` and the raw file bytes |
| List my originals | `GET /demo/vault/assets` |
| Retrieve metadata | `GET /demo/vault/assets/:id` |
| Download original | `GET /demo/vault/assets/:id/download` |
| Export archive | `GET /demo/vault/export` (JSON: every record plus `contentBase64`) |

Assets are private to their uploader. The in-memory demo holds up to 50 files
(25 MiB total) and resets when the server restarts.
The hash verifies file integrity. It does not establish copyright ownership or authorship.
