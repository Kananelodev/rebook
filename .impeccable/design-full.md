---
name: Rebook
description: The digital home for creatives. Poster type, paper and stickers.
colors:
  paper: "#F2F1EE"
  white: "#FFFFFF"
  fog: "#D9D9DB"
  linen: "#E9E5D6"
  linen-line: "#CFC9B6"
  sky: "#A8C8EA"
  wine: "#7B0A24"
  wine-tint: "#F2D6DC"
  ink: "#1C0D0E"
  ink-soft: "#4A3B3C"
  signal-blue: "#3A6BB3"
  ok: "#1E5E2E"
  warn: "#7A4B00"
  error: "#A3122C"
  info: "#2C5597"
typography:
  poster:
    fontFamily: "Montserrat, Arial Black, Arial, sans-serif"
    fontSize: "clamp(64px, 15vw, 224px)"
    fontWeight: 900
    lineHeight: 0.86
    letterSpacing: "-0.04em"
  headline:
    fontFamily: "Montserrat, Arial, sans-serif"
    fontSize: "34px"
    fontWeight: 900
    lineHeight: 0.98
    letterSpacing: "-0.03em"
  title:
    fontFamily: "Montserrat, Arial, sans-serif"
    fontSize: "22px"
    fontWeight: 800
    lineHeight: 1.1
  body:
    fontFamily: "Montserrat, Arial, sans-serif"
    fontSize: "16px"
    fontWeight: 500
    lineHeight: 1.5
  accent:
    fontFamily: "Instrument Serif, Georgia, serif"
    fontSize: "22px"
    fontWeight: 400
    lineHeight: 1.15
  label:
    fontFamily: "Space Mono, ui-monospace, monospace"
    fontSize: "11px"
    fontWeight: 400
    letterSpacing: "0.1em"
rounded:
  sm: "10px"
  input: "14px"
  md: "16px"
  lg: "22px"
  pill: "999px"
spacing:
  "1": "4px"
  "2": "8px"
  "3": "12px"
  "4": "16px"
  "5": "24px"
  "6": "32px"
  "7": "48px"
  "8": "64px"
  "9": "96px"
components:
  button-primary:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.white}"
    rounded: "{rounded.pill}"
    height: "52px"
    padding: "0 24px"
  button-primary-hover:
    backgroundColor: "{colors.wine}"
  button-secondary:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    height: "52px"
  button-sky:
    backgroundColor: "{colors.sky}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
  input:
    backgroundColor: "{colors.white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.input}"
    height: "52px"
  tile-wine:
    backgroundColor: "{colors.wine}"
    textColor: "{colors.white}"
    rounded: "{rounded.lg}"
  tile-ink:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.white}"
    rounded: "{rounded.lg}"
  bubble-ink:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.white}"
    rounded: "16px 16px 16px 4px"
---

# Design System: Rebook

## Overview

**Creative North Star: "The Creator's Poster"**

Rebook looks like a creator's own printed zine: a street poster, paper and stickers, not a fintech dashboard. Huge Montserrat Black headlines split into a solid word and an outlined word (PRO|TECTED, STU|DIO) carry the voice. A small handwritten-feeling serif aside answers back ("again?", "not anymore."), and tiny mono captions handle dates and metadata. Black-and-white photography sits in arch cutouts on dotted paper with one wine shape behind it.

The landing page is loud: full-bleed signal-blue and ink fields. App screens stay calm and scannable on a paper ground, and the brand lives in one coloured hero tile per screen, the note bubbles, the sparkle and the pill buttons. Light only: the product is used on phones in daylight.

**Key Characteristics:**
- Solid + outline split headlines in Montserrat 900, uppercase on posters and page titles.
- Instrument Serif italic only for short asides, never for body text.
- One saturated pop per region: wine on paper, sky on ink, white on signal blue.
- Pill buttons; 22px tiles; chat-style note bubbles with one squared corner.
- The four-point sparkle as the single ornament.

## Colors

The palette comes from the brand board: Fog, Linen, Sky, Wine, Ink, plus Signal blue for poster fields.

### Primary
- **Ink** (#1C0D0E): text, primary buttons, dark tiles, the sidebar and bottom tab bar.
- **Wine** (#7B0A24): the one pop of colour. Links, the primary hover, accent serif lines, the hero earnings tile, and the ellipse behind photos.

### Secondary
- **Sky** (#A8C8EA): the active nav pill, Studio poster field, chart bars, and serif accents on ink.
- **Signal blue** (#3A6BB3): poster fields that carry white headlines (landing hero, the join band). Never small text on paper.

### Neutral
- **Paper** (#F2F1EE): the page ground.
- **White** (#FFFFFF): cards, inputs, dotted paper.
- **Linen** (#E9E5D6) and **Fog** (#D9D9DB): quiet tiles and stat chips.
- **Ink soft** (#4A3B3C): secondary text.

### Status
OK #1E5E2E (Paid, Approved), Warn #7A4B00 (Changes requested), Error #A3122C, Info #2C5597 (Requested, Delivered). Chips put the colour on a 12% tint of itself.

### Named Rules
**The One Pop Rule.** Each region has one saturated accent. Wine never shares a tile with signal blue.

## Typography

**Display:** Montserrat 900 (self-hosted, @fontsource)
**Accent:** Instrument Serif Italic 400
**Label:** Space Mono 400/700

- **Poster** (900, clamp(64px, 15vw, 224px), 0.86, -0.04em): hero and join headlines.
- **Headline** (900, 34px mobile / 46px desktop, -0.03em, uppercase): page titles via PageHead or a tile poster.
- **Title** (800, 22–26px): section and card headings.
- **Body** (500, 16px, 1.5): everything readable. Keep the measure under about 65ch.
- **Accent** (Serif italic, 20–46px): taglines and one-line asides, in wine on paper and in sky on ink.
- **Label** (Mono 11px, uppercase, 0.1em tracking): folios, dates, table heads and the Simulated badge.

**The scale** (tokens in `web/src/styles/tokens.css`; use `var(--fs-*)`, never a literal size):

| Token | Size | Use |
|---|---|---|
| `--fs-label` | 11px | Mono caps: captions, meta, tags |
| `--fs-micro` | 12px | Chips, badges, fine print |
| `--fs-small` | 14px | Secondary text, hints, facts |
| `--fs-ui` | 15px | Buttons, nav, form controls |
| `--fs-body` | 16px | Body |
| `--fs-lede` | 18px | Lead paragraphs, h3, lesson text |
| `--fs-title` | 22px | h2, serif asides, card titles |
| `--fs-figure` | 24px | Money figures, stat values, wordmark |
| `--fs-subhead` | 28px | Large card titles, h2 on wide screens |
| `--fs-headline` / `--fs-headline-lg` | 34 / 46px | h1 on phones / wide screens |
| `--fs-numeral` | 60px | Step numbers, sample figures |
| `--fs-step`, `--fs-tagline`, `--fs-display-mixed`, `--fs-display`, `--fs-page-poster`, `--fs-hero`, `--fs-band`, `--fs-poster` | fluid | Section, tagline and poster headlines (clamp values in tokens.css) |

### Named Rules
**The Split Rule.** A poster title is one word split into a solid half and an outlined half (stroke 2–3px, tracking -0.005em on the outline so the strokes don't cross). Screen readers get the whole word through aria-label.

## Layout

Mobile-first at 390px. Containers are a max of 1240px (landing) and 980px (app main). The sidebar is 248px from 1024px wide. Spacing uses the 8-point scale (4–96). App screens follow one order: a poster title or coloured hero tile, then content cards, then the primary action as a full-width pill. The bottom tab bar floats 12px from the edges as an ink pill.

## Elevation & Depth

Mostly flat, built from tonal fields. Cards use only the soft `0 1px 2px` shadow, and floating chrome (the tab bar, toasts, hover lift on creator cards) uses `0 10px 28px rgba(28,13,14,0.14)`. No borders together with shadows.

## Shapes

Pills for every button, tab and toggle. Tiles and cards are 22px (`--radius-lg`); inputs and thumbnails 14px (`--radius-input`); small chips 10px (`--radius-sm`). Note bubbles are 16px with one 4px corner (`--radius-notch`) pointing at the speaker. The landing page's faux phone uses `--radius-device` (40px) and `--radius-screen` (30px). Photos sit in arches (999px top corners, 14–18px bottom) over a wine ellipse on dotted paper (1.3px dots on a 20px grid).

## Components

- **Buttons:** primary (ink, hover wine), secondary (1.5px ink outline, hover fills ink), sky, light and outline-light on dark fields, ghost (wine text). 52px tall on mobile, 46px on desktop; they press to 0.97 scale.
- **PageHead:** a poster-style h1 with an optional outlined half and a serif `sub` tagline.
- **Hero tiles:** `tile-wine` (Earnings), `tile-ink` (Vault), `tile-sky` (Studio), and signal blue on posters.
- **Note bubbles:** `bubble-ink`, `-wine`, `-sky`, `-paper`; `bubble-right` flips the squared corner.
- **Stage / photoFill:** the arch photo composition. Photos load from the `web/public/photos/` folder (`hero.jpg`, `myths.jpg`, `studio.jpg`, `hub.jpg`, `vault.jpg`; see its README) over a halftone placeholder.
- **Simulated badge:** an ink pill with mono uppercase text, on every money surface.
- **Inputs:** white, 1.5px warm-grey border; focus turns the border ink with a 3px sky ring.

## Do's and Don'ts

- **Do** label every money figure as simulated or sample.
- **Do** keep the serif to a single line or phrase.
- **Do** theme browser surfaces: wine text selection, a signal-blue focus ring, an ink scrollbar.
- **Don't** put a mono label or tag above a heading. Labels go in folios, corners, the vertical edge, or below the copy.
- **Don't** use gradient text, glass, or hard offset shadows.
- **Don't** add a second accent colour inside a tile.
- **Don't** show placeholder "PHOTO" labels. Use the halftone fill until real photos land.
