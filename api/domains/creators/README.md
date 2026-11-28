# api/domains/creators

Creator Hub (`hub.ts`): the creator's professional profile, portfolio and services.

- A profile has a unique handle (`/c/:handle`), name, discipline, location, bio and up to 6 links.
- Portfolio items point to the creator's own Vault images. Publishing needs explicit permission
  (`permissionConfirmed: true`) and writes a **separate public copy**: re-encoded to a JPEG of at
  most 1600 px, with camera metadata (EXIF, GPS) removed. The Vault original is never served publicly.
  Unpublishing deletes the copy.
- Services have a title, price (integer cents), deliverables, usage rights and turnaround; only published services can be booked.
- The public view shows published work and services only: no Vault ids, fingerprints or follower counts.

| Route | Who |
|---|---|
| `GET /api/hub`, `PUT /api/hub/profile`, `POST /api/hub/publish` | Creator (own Hub) |
| `POST /api/hub/items`, `POST /api/hub/items/:id/publish`, `/unpublish`, `DELETE /api/hub/items/:id` | Creator |
| `POST /api/hub/services`, `PUT /api/hub/services/:id`, `POST /api/hub/services/:id/publish` | Creator |
| `GET /api/public/creators[?q=]`, `GET /api/public/creators/:handle`, `GET /api/public/media/:id` | Anyone, signed out |

Checks: `tests/unit/creators/hub.check.mjs`.
