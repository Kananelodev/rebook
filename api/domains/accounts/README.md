# api/domains/accounts

Identity, membership and permissions. Roles: learner, creator, manager, cashier. A cashier is scoped to one business.

## D2 demo backend

The isolated demo uses fictional profiles from the Team Brief v2 journey.
Thando can learn and create, Naledi can create, Mr Dlamini manages the car wash,
and its cashier can confirm purchases. A second business cashier gives the team
a way to demonstrate a denied cross-business request.

When the app scaffold is ready, create one `createDemoAccounts("demo")` instance
only in demo configuration. Expose its fixture picker and sign-in only in that
environment. Use the issued token as a bearer credential. Pass the authenticated
actor to D6 booking operations and D7 confirmation. Use the business ID from
the booking or campaign loaded by the server to check membership. Map
`UNAUTHENTICATED` to HTTP 401 and `FORBIDDEN` to HTTP 403.

Sessions expire after eight hours and reset on restart. This module supplies
the server-side contract. HTTP routes and the sign-in screen belong in the
app scaffold. Use the real identity provider and stored memberships for a live
deployment.

Run the checks with Node 24:

```sh
node --test tests/unit/accounts/demo-accounts.check.mjs
```

### Individual client demo

Sign in as `demo-client` to request a personal booking. A second fixture,
`demo-other-client`, can be used to check ownership boundaries. Clients
have no business memberships.

Send `POST /demo/client/bookings` with a published `creatorSlug`, a
`deadline` (YYYY-MM-DD), and the proposed `usageRights`. The server uses
the published service description and price. The booked creator can accept
and deliver. Only the requesting client can approve, request changes, or
read the buyer's simulated settlement. Individual bookings do not support
business campaigns.
