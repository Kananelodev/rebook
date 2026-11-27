# Rebook

Team FORGE hackathon build: Academy → Creator storefront → SMME booking → in-store redemption → simulated payout.

- Analysis: [`docs/rebook/system-analysis.md`](docs/rebook/system-analysis.md)
- Design & layout: [`docs/rebook/system-design.md`](docs/rebook/system-design.md)
- Pilot proposal (P5): [`docs/rebook/pilot-proposal.md`](docs/rebook/pilot-proposal.md)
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
