# api/domains/studio

Brief draft generation and approval.

## Studio draft API

All requests require a demo bearer session.

- `POST /demo/studio/drafts` creates an editable draft. Send
  `kind` (`production-plan` as a creator or `brief` as the demo business manager),
  `goal`, `equipment`, `platforms` and `budgetCents` as whole cents.
- `GET /demo/studio/drafts/:id` reads your draft.
- `PUT /demo/studio/drafts/:id` saves the full edited `{ content }` object.
- `POST /demo/studio/drafts/:id/approve` approves and locks the draft.
- The manager can pass the ID of their approved brief as `briefId` when
  creating a booking. Omitting it uses the original demo fixture.

The response includes `source` (`template` or `ai`) and a human-readable notice.
By default the server uses local templates and makes no provider requests.
To opt in with fictional demo data, set `REBOOK_STUDIO_AI=on`,
`OPENAI_API_KEY`, and `OPENAI_STUDIO_MODEL` on the server. Missing
configuration, a five-second provider timeout, and invalid output all fall
back to the template. Approval updates draft state and does not publish
or send anything. Booking fees and payouts remain controlled by the booking
and settlement modules. Drafts reset when the demo server restarts.
