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
