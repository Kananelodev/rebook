# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
- **Emerging independent creatives in South Africa** (photographers, videographers, podcasters, content creators), often young and early in their careers, mostly on phones and mobile data. Their job is to protect their work, look professional without a big following, get paid work and keep proof of what they've earned.
- **Small businesses (SMMEs) and individual clients** who need content, such as menu photos or a short promo video, from a local creator, with clear terms and a safe way to pay.

## Product Purpose
Rebook helps independent creatives build, protect and grow a creative business that survives losing any single social media account. Success means a creator can show a public profile, get booked by a local business, deliver, and walk away with an exportable record of the job and the payment.

## Positioning
A creator's professional identity and income history live on Rebook, not on a social platform. The Vault (fingerprinted originals plus export) and the earnings record are owned by the creator and portable. Credibility comes from work and completed jobs, not follower counts.

## Operating Context
- The core journey: Vault → Creator Hub → Studio AI → Connect booking → Earnings.
- Mostly phone-sized screens (390 px wide is the design target).
- It's demoed live at the NEMISA hackathon (Team FORGE): a 2-minute Round 1 cut and a full demo (`docs/rebook/demo-script.md`).

## Capabilities and Constraints
Real in the MVP:
- Google sign-in (verified email) or email and password, as a creator, business or individual client. Fictional demo profiles exist behind `DEMO_MODE` for local development and tests only; production runs with it off.
- **Trust and verification (marketplace core):**
  - Email and phone codes. In demo mode the code is shown on screen, standing in for a real inbox and SMS.
  - **ID verification:** a valid SA ID number (checksum, age 18+) plus an ID photo and a selfie, **reviewed by a Rebook admin**. Documents are deleted after the decision.
  - **Business verification:** a CIPC number plus proof, after the manager's own ID check, also admin-reviewed.
  - Only ID-verified creators can publish services, and only contact-verified people can book.
  - Profiles can be reported, and admins can hide them.
- **Vault:** private uploads of up to 5 MB each, free tier 100 files or 50 MB; server SHA-256 fingerprint and upload time; download; JSON export; an in-browser check.
- **Creator Hub:** profile, portfolio published from the Vault only with explicit permission (as a re-encoded copy with metadata stripped), priced services, a public link `/c/:handle`, and a directory.
- **Studio AI:** creator production plans (outline, checklist, schedule, clip ideas, per-platform captions) and business briefs, through Gemini with an editable template fallback. Drafts are approved before use.
- **Connect:** a business or client books a published service from the creator's profile. Terms (fee, scope, usage rights, deadline) are shared and lock on accept. The payment hold is **simulated**. Delivery is saved to the Vault; the client approves or requests changes.
- **Earnings:** fee − 10% platform fee = payout, per job and in total, with CSV export. The payer's view shows what they paid. **Everything is simulated.**

Not in the MVP. Never claim these:
- Pricing or a Pro plan (undecided)
- Automated ID checks or checks against government databases (verification is a manual admin review), and "vetted for quality" (we verify identity, not talent)
- Refunds or money-back guarantees
- Businesses posting jobs
- AI suggesting prices, fees or payouts
- Real money movement
- Messaging
- Academy courses (stretch goal)

## Brand Commitments
- **Name:** "rebook." (lowercase wordmark with a full stop).
- **Voice:** short sentences, plain words, a little attitude ("you need 100k followers to get paid. again?").
- **Taglines:** "Lose your account. Keep your career." · "the digital home for creatives" · "your creative legacy starts here".
- **Binding visual direction:** the approved brand board and screens (Rebook Brand and Screens export, 28 Nov 2026), recorded in DESIGN.md.

## Evidence on Hand
- There are no real photos, testimonials, customers or statistics yet. Photo slots are placeholders for the team's own photos (`web/public/photos/`).
- All demo people, businesses and amounts are fictional and must be labelled as sample or simulated where shown.

## Product Principles
1. Truth over hype: show only what the product does, and label simulated money as simulated.
2. The creator owns the record: export and portability come first.
3. Work, not followers, is the credibility signal.
4. Phone first, data light.
5. Humans approve anything AI drafts.

## Accessibility & Inclusion
WCAG 2.2 AA contrast and keyboard access. Text-first, works on low-end phones and slow connections. Respect reduced motion.
