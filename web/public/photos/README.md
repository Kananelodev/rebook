# Photos

## Where photos appear

| File | Where |
|---|---|
| `photos/hero.jpg` | Landing hero arch (portrait, 3:4) |
| `photos/myths.jpg` | Landing "creator myths" arch (portrait, 3:4) |
| `photos/studio.jpg` | Landing tools grid tile |
| `assets/avatars/<person>.jpg` | Demo avatars and each demo creator's Hub header |
| Creators' own Vault images | The Vault header and their portfolio |

Any slot without a file shows the halftone placeholder.

## The demo photos are AI-generated

The current photos are synthetic, made for fictional demo profiles. Public pages label them
"Sample profile · AI-generated photos", and their captions say so too. Never present them as real creators.

To keep them from reading as AI, `npm run photos:grade` puts them through the brand's print treatment.
It reads the untouched originals in `db/rebook-demo-assets/source/` and rewrites the graded copies:

- **Portraits** become black-and-white (red-weighted mix for natural skin), with a contrast curve,
  lifted "matte" blacks, film grain and a slightly tighter crop. This removes the warm studio grade
  and the plastic-smooth skin.
- **Work photos** get less saturation, a cooler grade and compressed highlights, so lamps and sun stop
  blooming, plus light grain. They stay in colour because they stand for a creator's real work.
- **Arch slots** add a faint halftone screen in CSS.

## Replacing them with real photos (the real fix)

Grading hides the tells; real photos remove them. A phone is enough:

1. **People at work, not posing:** hands on a camera, at a mixing desk, mid-conversation. Avoid
   centred headshots against plain backdrops.
2. **Natural light,** with a little mess left in the frame (cables, coffee cups, a busy street).
   Real scenes are never perfectly tidy.
3. **Shoot in colour,** then grade: drop the originals into `db/rebook-demo-assets/source/` and run
   `npm run photos:grade`.
4. **Written consent** from everyone recognisable. Keep it with the team's records.
