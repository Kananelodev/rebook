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
  on-ink-muted: "#CBBFC0"
  on-ink-body: "#E6DCDD"
  placeholder: "#776A6B"
  halftone-light: "#CFCFCF"
  halftone-mid: "#8E8E8E"
  halftone-dark: "#4E4E4E"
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
  micro:
    fontFamily: "Montserrat, Arial, sans-serif"
    fontSize: "12px"
    fontWeight: 800
    lineHeight: 1.3
  small:
    fontFamily: "Montserrat, Arial, sans-serif"
    fontSize: "14px"
    fontWeight: 500
    lineHeight: 1.45
  ui:
    fontFamily: "Montserrat, Arial, sans-serif"
    fontSize: "15px"
    fontWeight: 800
    lineHeight: 1.1
  lede:
    fontFamily: "Montserrat, Arial, sans-serif"
    fontSize: "18px"
    fontWeight: 500
    lineHeight: 1.55
  figure:
    fontFamily: "Montserrat, Arial, sans-serif"
    fontSize: "24px"
    fontWeight: 900
    lineHeight: 1.05
  subhead:
    fontFamily: "Montserrat, Arial, sans-serif"
    fontSize: "28px"
    fontWeight: 900
    lineHeight: 1.05
  headline-lg:
    fontFamily: "Montserrat, Arial, sans-serif"
    fontSize: "46px"
    fontWeight: 900
    lineHeight: 0.98
  numeral:
    fontFamily: "Montserrat, Arial, sans-serif"
    fontSize: "60px"
    fontWeight: 900
    lineHeight: 1
  step:
    fontFamily: "Montserrat, Arial, sans-serif"
    fontSize: "clamp(24px, 2.6vw, 34px)"
    fontWeight: 900
    lineHeight: 1.05
  tagline:
    fontFamily: "Instrument Serif, Georgia, serif"
    fontSize: "clamp(26px, 3vw, 40px)"
    fontWeight: 400
    lineHeight: 1.08
  display-mixed:
    fontFamily: "Montserrat, Arial, sans-serif"
    fontSize: "clamp(38px, 4.8vw, 66px)"
    fontWeight: 900
    lineHeight: 0.98
  display:
    fontFamily: "Montserrat, Arial, sans-serif"
    fontSize: "clamp(42px, 5.6vw, 80px)"
    fontWeight: 900
    lineHeight: 0.92
  page-poster:
    fontFamily: "Montserrat, Arial, sans-serif"
    fontSize: "clamp(42px, 12vw, 60px)"
    fontWeight: 900
    lineHeight: 0.86
  hero:
    fontFamily: "Montserrat, Arial, sans-serif"
    fontSize: "clamp(44px, 12vw, 96px)"
    fontWeight: 900
    lineHeight: 0.88
  band:
    fontFamily: "Montserrat, Arial, sans-serif"
    fontSize: "clamp(60px, 11vw, 168px)"
    fontWeight: 900
    lineHeight: 0.86
rounded:
  notch: "4px"
  sm: "10px"
  input: "14px"
  md: "16px"
  lg: "22px"
  screen: "30px"
  device: "40px"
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

<!-- impeccable:design-map -->
Name: Rebook
Colors: primary: ink #1C0D0E; secondary: sky #A8C8EA; neutral: paper #F2F1EE; primary: wine #7B0A24; secondary: signal-blue #3A6BB3; neutral: linen #E9E5D6; neutral: fog #D9D9DB
Fonts: Montserrat (poster, headline, title, body); Instrument Serif (accent); Space Mono (label)
Spacing: 1 4px, 2 8px, 3 12px, 4 16px, 5 24px, 6 32px, 7 48px, 8 64px, 9 96px
Type scale: label 11, micro 12, small 14, ui 15, body 16, lede 18, title 22, figure 24, subhead 28, headline 34/46, numeral 60, plus fluid poster steps (tokens --fs-*)
Radius: notch 4px, sm 10px, input 14px, md 16px, lg 22px, screen 30px, device 40px, pill 999px
North Star: "The Creator's Poster"
Rules:
- The One Pop Rule. Each region has one saturated accent.
- The Split Rule. A poster title is one word split into a solid half and an outlined half (stroke 2–3px, tracking -0.005em on the outline so the strokes don't cross).
Don't:
- Don't put a mono label or tag above a heading.
- Don't use gradient text, glass, or hard offset shadows.
- Don't add a second accent colour inside a tile.
- Don't show placeholder "PHOTO" labels.
Do:
- Do label every money figure as simulated or sample.
- Do keep the serif to a single line or phrase.
- Do theme browser surfaces: wine text selection, a signal-blue focus ring, an ink scrollbar.
- Do size type and corners with the --fs-* and --radius-* tokens, never literal values.
Map: web/public/photos/
Full: .impeccable/design-full.md (read a section when you need its detail)
