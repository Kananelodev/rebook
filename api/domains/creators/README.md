# api/domains/creators

Publication and portfolio permissions.

## Creator Hub demo API

With a creator bearer session:

- `GET /demo/portfolio` retrieves your published record, including your Vault asset ID, or `null`.
- `POST /demo/portfolio` returns a private preview with a JPEG data URL.
- `PUT /demo/portfolio` publishes the profile and JPEG copy.
- `DELETE /demo/portfolio` removes public access to the profile and copy.

Send `headline`, `location`, `title`, `description`, `service`, `priceRand`
(whole rand), `assetId` (a JPEG, PNG or WebP in your Vault), and
`publishPermission: true` for preview and publishing.

Visitors can read `GET /demo/creators/:slug` and follow its `imageUrl`.
Public responses expose only the profile fields and resized JPEG copy. The
Vault ID and original stay owner-only. The preview returns the same profile
data with an inline copy so the frontend can render it with the same component.
The demo supports one published project and one priced service per creator.
