# Rebook — UI/UX design guidelines

> v1 starting point for the Figma/Canva designs. Once the mockups are done, we turn them into code.
> Every colour pair below was checked against WCAG AA contrast (4.5:1 for normal text).

## 1. Design principles
1. **Mobile first.** Most creators, SMMEs and cashiers will use a phone. Design at 390px wide first, then scale up.
2. **Light on data.** Text first, compressed images, no autoplay video, and skeleton loaders instead of spinners.
3. **One main action per screen.** Each screen has a single primary (green) button.
4. **Money and rules are always visible.** Fee, scope, usage rights, deadline and bonus cap stay on screen, never hidden in a menu.
5. **Be honest about the demo.** Anything simulated (payouts, settlements) carries a visible `SIMULATED` badge.

## 2. Colour palette

### Brand
| Token | Hex | Use |
|---|---|---|
| `primary-600` | `#0B6E4F` | Main buttons, links, active nav, brand colour (growth/money green) |
| `primary-700` | `#08513A` | Button hover/pressed, dark hero sections |
| `primary-50`  | `#E7F3EE` | Selected states, tinted cards, info panels |
| `accent-500`  | `#F5B700` | Highlights, bonus/reward badges, star ratings (**always with dark text**) |
| `accent-50`   | `#FFF6D6` | Accent tint backgrounds, "new" banners |
| `accent-700`  | `#8A5A00` | Text on top of accent-50 |

### Neutrals
| Token | Hex | Use |
|---|---|---|
| `ink-900`     | `#14171F` | Headings, body text |
| `ink-600`     | `#4A5160` | Secondary text, labels |
| `ink-400`     | `#6B7280` | Placeholder, captions, helper text (lightest colour allowed for text) |
| `border`      | `#E3E6EA` | Dividers, input borders, card outlines |
| `surface`     | `#FFFFFF` | Cards, modals, inputs |
| `background`  | `#F7F8F4` | Page background (warm off-white) |

### Status (these map to booking and token states)
| Token | Hex | Use |
|---|---|---|
| `success` | `#1F7A45` | Approved, Redeemed, Paid (simulated) |
| `warning` | `#B7791F` | Changes requested, Expiring soon |
| `error`   | `#C2352B` | Expired, Failed, Invalid token |
| `info`    | `#2456C7` | Requested, Delivered, tips |

For status chips, put the colour on a light tint of itself (about 10% opacity) with the full colour as the text.

### Dark mode (optional, nice to have)
| Token | Hex |
|---|---|
| `background` | `#0F1412` |
| `surface`    | `#182019` |
| `text`       | `#EEF2EF` |
| `text-muted` | `#A3ADA8` |
| `primary`    | `#34C38F` (with `#0F1412` text on buttons) |

**Ratio guide:** about 70% neutrals, 20% green, 10% marigold and status colours.

## 3. Typography
Both fonts are free on Google Fonts, Figma and Canva.

- **Headings:** Plus Jakarta Sans, weights 700 and 600
- **Body/UI:** Inter, weights 400, 500 and 600

| Style | Mobile | Desktop | Weight | Line height |
|---|---|---|---|---|
| Display (hero) | 32 | 48 | 700 | 1.15 |
| H1 | 28 | 36 | 700 | 1.2 |
| H2 | 22 | 28 | 600 | 1.25 |
| H3 | 18 | 20 | 600 | 1.3 |
| Body | 16 | 16 | 400 | 1.5 |
| Body small | 14 | 14 | 400 | 1.5 |
| Label/Button | 14–16 | 16 | 600 | 1.2 |
| Caption | 12 | 12 | 500 | 1.4 |

Keep body text at 16px or larger on mobile, and keep line length under about 70 characters.
Show prices like this: **R 450.00** (rand symbol, space, two decimals).

## 4. Layout and grid

### Frame sizes to design in (Figma)
| Device | Frame | Columns | Margin | Gutter |
|---|---|---|---|---|
| Mobile | 390 × 844 | 4 | 16 | 16 |
| Tablet | 768 × 1024 | 8 | 32 | 24 |
| Desktop | 1440 × 900 | 12 | auto (content max **1200px**, centred) | 24 |

Code breakpoints will be: `sm 640`, `md 768`, `lg 1024`, `xl 1280`.

### Spacing (8-point system)
Only use these values for padding, gaps and margins: **4, 8, 12, 16, 24, 32, 48, 64, 96**.
- Inside cards: 16 on mobile, 24 on desktop
- Between sections: 48 on mobile, 96 on desktop
- Between form fields: 16

### Shape and depth
| Token | Value | Use |
|---|---|---|
| `radius-sm` | 8px | Buttons, inputs, chips |
| `radius-md` | 12px | Cards |
| `radius-lg` | 20px | Modals, bottom sheets, hero images |
| `radius-full` | 999px | Avatars, pills |
| `shadow-sm` | `0 1px 2px rgba(20,23,31,.06)` | Cards |
| `shadow-md` | `0 8px 24px rgba(20,23,31,.10)` | Modals, dropdowns, sticky bars |

### Navigation pattern
- **Mobile:** a top bar with the logo and profile, plus a **bottom tab bar** of up to 4 tabs that change by role.
  - Creator: Home · Academy · Bookings · Earnings
  - Business: Home · Find creators · Bookings · Campaigns
  - Cashier: a single screen, Redeem (no tabs)
- **Desktop:** a top nav on public pages; dashboards get a **left sidebar** (240px) plus the content area.

## 5. Components to design (make these Figma components)
- **Buttons:** Primary (green fill, white text), Secondary (white with a green border), Ghost (text only), Destructive (red). Height 48 on mobile, 40 on desktop. Include default, hover, pressed, disabled and loading states.
- **Inputs:** text, textarea, select, date, currency (R prefix), file upload. Height 48, 1px `border`, 2px `primary-600` on focus, red plus helper text on error.
- **Cards:** creator card (photo, name, speciality, from-price, rating), offer card, booking card, lesson card.
- **Status chip:** for every state below.
- **Booking stepper:** Requested → Accepted → Delivered → Approved (with a "Changes requested" loop).
- **Money summary block:** Fee · Scope · Usage rights · Deadline (reused on the offer, booking and payout screens).
- **Token / QR card:** a big code, a countdown to expiry, and status.
- **Empty states, toasts, a modal/bottom sheet, avatar, `SIMULATED` badge.**

### Status chip mapping
| State | Colour |
|---|---|
| Requested | info |
| Accepted | primary |
| Delivered | info |
| Changes requested | warning |
| Approved | success |
| Token issued | primary |
| Token redeemed | success |
| Token expired | error |
| Brief draft | neutral (ink-600 on border) |
| Brief approved | success |

## 6. Screens for the demo journey
Design them in this order, because it follows the hackathon demo:

1. **Landing page:** hero ("Get booked. Get paid."-style headline), how it works in 3 steps, sections for creators and for businesses, CTA.
2. **Sign up / choose role:** Learner/Creator · Business · Cashier.
3. **Academy lesson:** text-first lesson, progress bar, and a "Submit your sample" upload.
4. **Creator storefront (public share link):** portfolio grid, one priced offer, "Book this creator" CTA.
5. **Creator Hub dashboard:** profile completeness, offers, incoming bookings.
6. **Marketplace:** creator cards plus simple filters.
7. **Studio AI brief builder:** form plus an AI-suggested brief, with "Edit", "Use template" (fallback) and "Approve brief".
8. **Booking detail:** stepper, money summary block, deliverable upload, Approve / Request changes.
9. **Campaign + redemption token:** business creates a campaign (bonus cap shown); customer gets a token/QR.
10. **Cashier redeem screen:** very simple, with a big input/scan button and large success/fail feedback.
11. **Results and payout:** the business sees redemptions; the creator sees base fee + bonus = payout, all marked `SIMULATED`.

## 7. Imagery, icons and voice
- **Photography:** real, warm, local South African small businesses and creators. No generic stock-office imagery.
- **Icons:** [Lucide](https://lucide.dev) (free, with Figma plugin), 24px, 1.5–2px stroke, `ink-600` by default.
- **Voice:** short, friendly and direct. Write "You've been booked!" rather than "Booking request successfully submitted."

## 8. Hand-off checklist (before we build)
- [ ] Name the Figma colour styles **exactly** like the tokens above (e.g. `primary/600`, `ink/900`) so they map straight into code.
- [ ] Set up the text styles with the names from section 3.
- [ ] Use auto-layout with spacing values from the 8-point scale.
- [ ] Design mobile first for every screen, plus desktop for the landing page, storefront and dashboards.
- [ ] Share a Figma link with view access, or export PNGs at 2×. For Canva, share a view link.
- [ ] Export the logo as SVG.
