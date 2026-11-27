# api/domains/campaigns

One-time redemption tokens, bonus caps and sales attribution.

## D7 demo integration

Create one `DemoRedemptions` instance on the server. Register a campaign from an
approved D6 booking and agreed bonus terms. Resolve the public offer code to
the campaign ID server-side before issuing a token. Confirm with the authenticated
D2 actor and pass the returned attribution to D8. The actor and campaign terms
must come from the server. A matching retry returns the original
confirmation, including after the token expires. Changing the amount on a
confirmed token returns `CONFLICT`. Amounts are integer cents and times are
epoch milliseconds. An eligible purchase that would exceed the cap receives
zero bonus. Production campaigns always have zero bonus. Influencer bonuses
charge the buyer 10% extra and deduct 10% from creator earnings, with each fee
rounded to a whole cent. The cap applies to the agreed bonus before fees.
Report shown-but-unconfirmed tokens separately from confirmed sales. Have the
shopper flow call `markShown` on presentation, and have the cashier flow keep
a request visibly pending until the server acknowledges it. Deduplicate D8 totals by the
returned redemption ID.

Run the domain checks from the repository root with Node 24:

```sh
node --test tests/unit/campaigns/redemption.check.mjs
```

Demo state lives in one process and resets on restart. For a persistent or
multi-process deployment, enforce token uniqueness and update the budget and
redemption together in one database transaction. Route integration depends on
the app and authentication scaffold.
