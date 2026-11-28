# api/domains/marketplace

Booking terms (fee, scope, usage rights, deadline), delivery and approval.

## Booking (`booking.ts`) — D6
Framework-free rules; routes call these and persist the returned booking.

```
requested → accepted → delivered → approved
                           ↓   ↑
                  changes_requested
```

| Command | Who | From |
|---|---|---|
| `requestBooking` | manager of the approved brief's business | — (needs D4 offer + D5 approved brief) |
| `updateTerms` | creator or that manager | `requested` only — locked after acceptance |
| `acceptBooking` | booked creator | `requested` |
| `deliver` | booked creator | `accepted`, `changes_requested` |
| `approve` | manager of the booking's business | `delivered` |
| `requestChanges` | manager of the booking's business (note required) | `delivered` |
| `viewTerms` | creator or that manager — same view for both | any |

Errors are `BookingError` with a `code` for routes to map:
`FORBIDDEN` → 403, `INVALID_TRANSITION` / `TERMS_LOCKED` → 409, `VALIDATION` → 422.

Tests: `tests/unit/marketplace/booking.test.ts` (`npm test`).

## Team Brief v2 handoff

For the mentored demo, assign Naledi as mentor from trusted server data when
requesting Thando's booking. The booking view exposes the assigned mentor to
the manager and creator. After the creator accepts, the assigned mentor
approves the shoot plan, then reviews a specific immutable upload reference.
The creator delivers that reviewed file. If the business requests revisions,
the mentor reviews the revised work before the creator can redeliver.
Only the business manager gives final approval.

D2 supplies the signed-in actor. D7 should register a campaign only after
reading an approved booking from the server, using its booking and business
IDs. Keep payment holds and settlement in the payments flow. This module
supplies domain operations for the app to persist and expose.
