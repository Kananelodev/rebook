# Rebook — UI/UX design guidelines

> Matches **brand board v1** as it is built in the app (`web/src/styles/tokens.css` and `web/src/styles/app.css`).
> Design in Figma or Canva with these values so the mockups match the live site exactly.
> Every text colour pair listed under "Safe text pairs" passes WCAG AA contrast (4.5:1 or more).

## 1. Design principles
1. **Mobile first, light only.** People use Rebook on phones outdoors in daylight, so there is no dark mode. Design at 390px wide first, then scale up.
2. **Bold and editorial.** Heavy uppercase Montserrat headlines, an italic serif for the "voice", and mono labels for data. Colour comes in big blocks (tiles and bubbles), not gradients.
3. **One main action per screen.** Each screen has one ink-black pill button.
4. **Money and rules are always visible.** Fee, scope, usage rights, deadline and bonus cap stay on screen.
5. **Be honest about the demo.** Anything simulated (payouts, settlements) carries the black `SIMULATED` badge.

## 2. Colour palette

### Core brand
| Token | Hex | Use |
|---|---|---|
| `ink` | `#1C0D0E` | Primary buttons, headings, body text, footer, bottom tab bar, sidebar, logo tile |
| `wine` | `#7B0A24` | **Brand accent.** Links, the wordmark dot, button hover, italic sub-headings, avatars, active stepper, text selection |
| `sky` | `#A8C8EA` | Active nav tab, focus rings on inputs, selected choices, meters/charts, info notices. **Always with ink text** |
| `blue` | `#3A6BB3` | Hero poster and blue header, focus outline, browser theme colour. White text only at 18px+ or bold |
| `paper` | `#F2F1EE` | Page background |
| `white` | `#FFFFFF` | Cards, inputs, light buttons |

### Supporting
| Token | Hex | Use |
|---|---|---|
| `linen` | `#E9E5D6` | Tinted cards, ghost-button hover, image placeholders, warning notices |
| `linen-line` | `#CFC9B6` | Dividers on linen, empty stepper track |
| `wine-tint` | `#F2D6DC` | Error notice background, muted text on wine tiles |
| `fog` | `#D9D9DB` | Footer text and links on ink |
| `ink-soft` | `#4A3B3C` | Secondary text, icons |
| `text-subtle` | `#5B4A4B` | Captions, mono labels |
| `placeholder` | `#776A6B` | Input placeholders (the lightest colour allowed for text on white) |
| `ink-line` | `#3A2A2B` | Dividers and hover states on ink backgrounds |
| `on-ink-muted` | `#CBBFC0` | Inactive tabs and secondary text on ink |
| `on-ink-body` | `#E6DCDD` | Body text on ink |
| `border` | `#D9D6CF` | Card and divider lines on paper |
| input border | `#C9C4B8` | 1.5px input outline |
| `dot` | `#C9C6BE` | Dotted-paper background pattern (20px grid) |
| halftone | `#CFCFCF` → `#4E4E4E` (mid `#8E8E8E`) | Halftone photo-placeholder texture |

### Status
| Token | Hex | Use |
|---|---|---|
| `ok` | `#1E5E2E` | Approved, Redeemed, Paid (simulated), checklist done |
| `warn` | `#7A4B00` | Changes requested, Expiring soon |
| `error` | `#A3122C` | Expired, Failed, Invalid, form errors |
| `info` | `#2C5597` | Requested, Delivered, tips |

For status chips, use the status colour as the text on a 12% tint of the same colour mixed with white.

### Safe text pairs (checked)
| Text on background | Contrast |
|---|---|
| ink on paper | 16.7 |
| white on ink | 18.9 |
| white on wine | 11.0 |
| wine on paper / white | 9.7 / 11.0 |
| ink on sky | 10.9 |
| sky on ink | 10.9 |
| ink on linen | 15.0 |
| white on blue | 5.3 |
| wine-tint on wine | 8.1 |
| on-ink-muted on ink | 10.6 |

**Never** put sky text on paper or white (1.5, which is unreadable). Avoid blue text on paper for body copy (4.7, which only just passes).

**Rough ratio:** about 60% paper and white, 25% ink, 10% wine, 5% sky and blue.

## 3. Typography
The fonts are bundled in the app. All are free on Google Fonts, and in Figma and Canva.

| Role | Font | Weights | Use |
|---|---|---|---|
| Display and body | **Montserrat** | 500, 600, 700, 800, 900 | Headings (800–900), body text (500), buttons (800) |
| Voice | **Instrument Serif** *Italic* | 400 | Sub-headings under page titles, highlighted words, quotes |
| Data | **Space Mono** | 400, 700 | Captions, labels, money labels, `SIMULATED` badge, numbers |

| Style | Mobile | Desktop | Font and weight | Line height | Notes |
|---|---|---|---|---|---|
| H1 / page title | 34 | 46 | Montserrat 900 | 0.98 | Letter spacing −3%. **UPPERCASE** on page heads |
| H2 | 22 | 26 | Montserrat 800 | 1.1 | Letter spacing −1% |
| H3 | 17 | 17 | Montserrat 800 | 1.25 | |
| Sub-heading | 21 | 21 | Instrument Serif Italic | 1.2 | Wine colour, sits under the H1 |
| Serif large | 22 | 22 | Instrument Serif Italic | 1.15 | |
| Body | 16 | 16 | Montserrat 500 | 1.5 | |
| Button | 15 | 15 | Montserrat 800 | 1.1 | |
| Wordmark | 24 | 24 | Montserrat 900 | 1 | Letter spacing −3%, with a wine "." (sky on dark) |
| Caption / meta | 11 | 11 | Space Mono 400 | — | UPPERCASE, letter spacing +10% |
| Money label | 10 | 10 | Space Mono 400 | — | UPPERCASE, letter spacing +10% |

Show prices like this: **R 450.00** (rand symbol, space, two decimals).

## 4. Layout and grid

### Frame sizes to design in
| Device | Frame | Columns | Side padding | Gutter |
|---|---|---|---|---|
| Mobile | 390 × 844 | 4 | 24 | 16 |
| Tablet | 768 × 1024 | 8 | 32 | 16 |
| Desktop | 1440 × 900 | 12 | 32 (content max **1240px**, centred) | 16–24 |

Code breakpoints are `640` (2-column cards), `768` (tablet padding, 2-column grids) and `1024` (sidebar appears, 3-column cards, larger headings).

### Spacing (8-point scale)
Only use **4, 8, 12, 16, 24, 32, 48, 64, 96**.
- Card padding: 24 top and bottom × 16 sides on mobile, 24 all round on desktop.
- Between form fields: 16. Between sections: 48 to 64.

### Shape and depth
| Token | Value | Use |
|---|---|---|
| `radius-sm` | 10px | Small elements |
| inputs | 14px | Text fields, selects |
| `radius-md` | 16px | Chat bubbles, medium cards |
| `radius-lg` | 22px | Cards, tiles |
| `radius-pill` | 999px | **All buttons**, chips, nav items, tab bar, meters |
| `shadow-sm` | `0 1px 2px rgba(28,13,14,.06)` | Cards |
| `shadow-md` | `0 10px 28px rgba(28,13,14,.14)` | Tab bar, modals, dropdowns |
| Motion | 140–160ms, `cubic-bezier(0.16, 1, 0.3, 1)` | Hover and focus transitions |

### Navigation
- **Public pages:** a sticky 64px header on paper, 94% opaque with blur, and a **1.5px ink bottom border**. It turns blue on the hero. Links are "Find creators" and "Academy". The footer is ink with fog text.
- **Mobile app:** a floating **ink pill tab bar** 12px from the bottom and sides, with up to 4 tabs. Inactive tabs are `on-ink-muted`; the active tab is a **sky pill with ink text**. Icons are 20px with 11px bold labels.
- **Desktop app (1024px and up):** a 248px **ink sidebar** with pill nav items. The active item is sky, hover is `ink-line`.
- Tabs by role:
  - Creator: Home · Jobs · Bookings · Earnings (or Academy for learners). The sidebar adds Creator Hub, Vault, Teach and Studio AI.
  - Business: Home · Find creators · Jobs · Bookings. The sidebar adds Match with AI, Briefs and Payments.
  - Admin: Home · Verifications · Reports · Courses.

## 5. Components (make these Figma components)
- **Buttons:** all pills, 52px tall on mobile and 46px on desktop (small buttons 34px), Montserrat 800 at 15px.
  - **Primary:** ink fill with white text. Hover turns wine.
  - **Light:** white fill with ink text. Hover turns sky.
  - **Sky:** sky fill with ink text.
  - **Ghost:** no fill, wine text. Hover gets a linen fill.
  - **Danger:** error-coloured outline. Hover gets an error fill with white text.
- **Inputs:** 52px tall, 14px radius, 1.5px `#C9C4B8` border on white. Hover border is `ink-soft`. Focus is an ink border **plus a 3px sky ring**. Errors get an error border with 14px bold error text. Currency fields have a bold "R" prefix.
- **Choices and checkboxes:** a selected choice card gets an ink border and sky fill. Checkboxes are 22px with a wine tick.
- **Cards:** white, 22px radius, `shadow-sm`. A *tinted* card is linen with no shadow.
- **Tiles (colour blocks):** wine (white text), ink (muted on-ink text, sky highlights), sky (ink text), linen (ink text) and blue (white text).
- **Chat bubbles:** 16px radius with one 4px corner pointing at the speaker. They come in ink, wine, sky and paper.
- **Status chip:** 26px tall pill, 12px Montserrat 800 text.
- **Stepper:** 6px pill bars in linen-line. The current step is wine; a warning step is warn.
- **Money summary:** Space Mono labels with Montserrat values (fee, scope, usage rights, deadline).
- **Notices:** info on sky, warning on linen with a linen-line border, error is error text on wine-tint, success is ink on a 12% ok tint.
- **Toast:** ink (wine for errors).
- **Avatar:** 64px wine circle with white Montserrat 900 initials.
- **Meter / bar chart:** sky fill on an `ink-line` track.
- **Backgrounds:** *dotted paper* (white with `dot` dots on a 20px grid) and *halftone* (grey photo placeholder).
- **`SIMULATED` badge:** 22px ink pill with 10px white Space Mono text, uppercase.

### Status chip mapping
| State | Chip colour |
|---|---|
| Requested / Delivered | info |
| Accepted / Token issued | wine |
| Changes requested / Expiring | warn |
| Approved / Redeemed / Paid | ok |
| Expired / Failed | error |
| Draft | ink-soft (neutral) |

## 6. Screens in the app today
Use these as the list of screens to design or refine:
- Landing (blue hero poster)
- Sign in and sign up (with Google)
- Creator directory and public Creator Hub page
- Creator Hub editor (Profile → Portfolio → Services → Preview & publish)
- Vault
- Academy catalogue, lesson, teach and course review
- Jobs: list, post a job, job detail
- Match with AI
- Studio AI briefs
- Bookings: list and detail (stepper + money summary)
- Earnings and payments (simulated)
- Verification
- Admin: verifications, reports, courses
- Terms

## 7. Imagery, icons and voice
- **Photography:** real, warm, local South African creatives and small businesses. Use the halftone pattern as a placeholder when there's no photo.
- **Icons:** line icons, 18–20px (36px in empty states), in `ink-soft` or wine.
- **Logo / app icon:** an ink rounded square (16px radius at 64px) with a white "r", a wine dot and a sky sparkle (`web/public/favicon.svg`).
- **Voice:** short, friendly and direct. Use the italic serif for the warm, human line under each title.

## 8. Hand-off checklist
- [ ] Name the Figma colour styles **exactly** like the tokens (`ink`, `wine`, `sky`, `blue`, `paper`, `linen`, and so on).
- [ ] Set up the text styles from section 3 (H1, H2, H3, Sub-heading, Body, Button, Caption, Money label).
- [ ] Use auto-layout with spacing from the 8-point scale, and pill radius on every button.
- [ ] Design mobile first for every screen, plus desktop for the landing page, public Creator Hub and dashboards.
- [ ] Share a Figma or Canva view link, or export PNGs at 2×.
- [ ] If you change a colour, tell me and I'll update `tokens.css` and this doc together.
