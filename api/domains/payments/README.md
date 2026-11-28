# api/domains/payments

Settlement, refunds and reconciliation. Demo payouts are **simulated** and must be labelled as such.

## D8 simulated booking earnings

Authenticate as a creator to read `GET /api/earnings` or download
`GET /api/earnings.csv`. Both use the same approved-booking records and
include totals per currency. Each booking party sees its own settlement in
`GET /api/bookings/:id` after approval, and the booking side reads its totals from `GET /api/payments`.

All amounts are integer cents and all records are marked simulated. The
baseline is 10% on either side, with a 20% share of the post-fee creator
amount going to the mentor on a mentored booking. The mentor share is based on the base fee. For campaign bookings, confirmed
redemptions add creator-side net bonuses and business-side bonus spend to
the same simulated settlement. Confirmed redemptions are keyed by their
redemption IDs so a replay does not change the totals.

Activate the influencer fixture via
`POST /api/bookings/:id/campaign?lane=influencer` as the manager. The server
uses R20 gross per eligible redemption, capped at R200 gross, before fees.
The default production lane awards zero. The creator JSON and CSV include
gross and net campaign bonus columns. The business results expose bonus
spend including its fee.
