# api/domains/studio

Studio AI (`studio.ts`): drafts that move `draft → approved`.

- **Production plan** (creators): outline, shot/audio checklist, schedule, 3 clip ideas, a caption per platform.
- **Brief** (business managers): objective, audience, key messages, deliverables, must-haves, timeline.
  An approved brief can be attached when booking (`briefId` on `POST /api/bookings`).

The provider is Gemini (`api/adapters/ai/gemini.ts`, `GEMINI_API_KEY`). AI output is validated against
the content schema. If AI is off (`AI_DISABLED=1` or no key), errors, times out (`AI_TIMEOUT_MS`) or returns an
invalid shape, the editable template is used and the draft records `source: "template"` with a notice.
The schemas have no money fields, so AI never sets prices, fees or payouts. Approval locks a draft and
does not publish or send anything.

Routes: `GET|POST /api/studio/drafts`, `GET|PUT|DELETE /api/studio/drafts/:id`, `POST /api/studio/drafts/:id/approve`.
Checks: `tests/unit/studio/studio.check.mjs`.
