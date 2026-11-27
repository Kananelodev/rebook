# api/domains/campaigns

One-time redemption tokens, bonus caps and sales attribution.

## D7 demo integration

Create one `DemoRedemptions` instance on the server. Register a campaign from an
approved D6 booking and agreed bonus terms. Resolve the public offer code to
the campaign ID server-side before issuing a token. Confirm with the authenticated
D2 actor and pass the returned attribution to D8. The actor and campaign terms
must come from the server. A second confirmation returns a `USED` conflict and
creates no additional attribution. Amounts are integer cents and times are
epoch milliseconds. An eligible purchase that would exceed the cap receives
zero bonus.

Run the domain checks from the repository root with Node 24:

```sh
node --test tests/unit/campaigns/redemption.check.mjs
```

Demo state lives in one process and resets on restart. For a persistent or
multi-process deployment, enforce token uniqueness and update the budget and
redemption together in one database transaction. Route integration depends on
the app and authentication scaffold.
