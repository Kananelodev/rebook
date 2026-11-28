# api/domains/payments

Settlement, refunds and reconciliation. Demo payouts are **simulated** and must be labelled as such.

## D8 simulated booking earnings

Authenticate as a creator to read `GET /demo/earnings` or download
`GET /demo/earnings.csv`. Both use the same approved-booking records and
include totals per currency. A booking's business manager can read
`GET /demo/bookings/:id/settlement` for its simulated charge after approval.

All amounts are integer cents and all records are marked simulated. The
baseline is 10% on either side, with a 20% share of the post-fee creator
amount going to the mentor on a mentored booking. This slice covers base
settlement. Existing campaign attribution remains available separately.
