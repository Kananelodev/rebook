# Rebook: demo script (D9)

Use a phone-sized browser window (390 px wide) or a real phone on the same network.
All people and businesses are fictional, and every payment is simulated.

## Before each rehearsal
```sh
npm run db:reset     # fresh fictional data
npm run build && npm start      # or: npm run dev (then use :5173)
```
To show the AI fallback live, restart with `AI_DISABLED=1` (or remove `GEMINI_API_KEY`).
Keep a photo on the device to upload, and a second one to deliver.

## Full journey (about 6 minutes)
| # | Who | Do | Say |
|---|---|---|---|
| 1 | Thando (demo profile) | **Vault** → upload a photo with project "Car-wash shoot" | "Every original gets a time-stamped fingerprint. It's private, and it's hers to export any time." |
| 2 | Thando | Under **Check a file against your Vault**, pick the same photo → *Match* | "If someone claims her work was edited, she can prove whether it changed. We're honest that this proves integrity, not authorship." |
| 3 | Thando | **Creator Hub** → Portfolio → *Add from Vault*, tick permission → publish | "She chooses what goes public. The original stays in the Vault, and only a copy is published." |
| 4 | Thando | **Preview & publish** → copy link | "One link that survives losing an Instagram account. Credibility comes from her work, not her followers." |
| 5 | Thando | **Studio AI** → "Car-wash promo shoot", goal, kit → *Draft my plan* → edit → *Approve* → copy a caption | "A production plan and captions per platform. If AI is down she gets an editable template, as you can see now." |
| 6 | Sipho, in a second window | Open the copied link signed-out, then **Book this service** → demo profile *Sipho Dlamini* → *Send booking request* | "The car wash books straight from her page. Fee, scope, usage rights and deadline are on record." |
| 7 | Thando | **Bookings** → open the request → *Accept booking* | "Payment is secured before she starts (simulated), and the terms lock." |
| 8 | Thando | *Deliver* the second photo with a note | "The delivery is fingerprinted into her Vault too." |
| 9 | Sipho | Open the booking → *Approve work* | "The business sees exactly what it paid." |
| 10 | Thando | **Earnings** → *Export CSV* | "R500 fee, minus the 10% platform fee: R450 payout, recorded and exportable." |

## Round 1 cut (under 2:00)
1. (0:00–0:20) The Vault story: "What happens to your career when your account is hacked?"
2. (0:20–0:50) Show steps 1 and 2: upload a photo and see it fingerprinted.
3. (0:50–1:20) Show steps 3 and 4: publish to the Creator Hub and open the public link.
4. (1:20–1:45) Show the booking already approved and the Earnings screen.
5. (1:45–2:00) The ask.

Pre-stage step 4 by running steps 6–9 once before going on stage.

## If something goes wrong
- A blank Studio result or an AI error: the template appears automatically, so carry on.
- Wrong account: sign out from the top bar and pick another demo profile.
- Messy data: `npm run db:reset` and restart the server.
