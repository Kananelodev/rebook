# Rebook

**Learn, create and protect.**

Rebook connects independent South African creatives with local businesses and individual clients. Creators can learn a skill, build a portfolio, keep their original work private and get booked. Businesses can find creators or post a brief and hire from the applicants.

[Live demo](https://rebook-nine-phi.vercel.app/) · [Browse creators](https://rebook-nine-phi.vercel.app/creators) · [Explore the Academy](https://rebook-nine-phi.vercel.app/academy) · [Demo script](docs/rebook/demo-script.md)

> **Hackathon demo.** Demo people and businesses are fictional. Fees, payments, payouts and earnings are simulated. No money moves through Rebook.

## What you can do

| Feature | What it does |
|---|---|
| **Academy** | Browse free courses, complete a practical task, and earn a badge after instructor review. Eligible creators can submit courses for admin review. |
| **Creator Hub** | Publish a portfolio and priced services. Public portfolio items are images. Signed-in visitors can privately report copied work for admin review. |
| **Creator Vault** | Keep originals in a private archive, export them, and check their recorded upload times and SHA-256 fingerprints. A fingerprint identifies file bytes and does not prove authorship. |
| **Studio AI** | Draft a shoot plan, platform captions or a business brief with Gemini. An editable template is available when Gemini is unavailable. |
| **Marketplace** | Search for creators, post a job, invite or hire a creator, record the fee and usage rights, deliver files, request changes, and leave a review after the job. |
| **Creator matching** | Describe a job and get suggested creators and reasons for the match. Rebook can fall back to its own ranking when Gemini is unavailable. |
| **Accounts and trust** | Sign in with Google or email and password. Regular users accept the demo terms before entering the workspace. The demo includes contact and identity review flows. |

## Try the demo

Open [Sign in](https://rebook-nine-phi.vercel.app/signin) and choose a fictional account under **Demo profiles**.

| Profile | Try this |
|---|---|
| **Sipho Dlamini** | Open Dlamini Car Wash’s dashboard, write a campaign brief, or post a job and invite a creator. |
| **Thando Mokoena** | View a photography portfolio, manage Vault files, or apply for a job. |
| **Naledi Khumalo** | Explore an audio-production portfolio or find her by searching for a car-wash jingle in creator matching. |
| **Sizwe Ndlovu** | Open the Academy as a learner and explore the course workflow. |
| **Lerato Nkosi** | Browse and book a service as an individual client. |

## Run locally

Use **Node.js 24** and npm. From the repository root:

```sh
npm ci
npm run dev
```

Open [localhost:5173](http://localhost:5173). The dev command seeds the fictional data, starts the API on port 3000 by default and runs the Vite frontend.

For optional configuration, copy `.env.example` to `.env`. Use `GEMINI_API_KEY` for live Gemini calls and `GOOGLE_CLIENT_ID` for Google sign-in. To test the Google popup locally, register the exact frontend origin in the OAuth Web client’s **Authorised JavaScript origins** and leave redirect URIs blank for this flow. Keep keys in the server environment.

### Commands

| Command | What it does |
|---|---|
| `npm run typecheck` | Checks TypeScript for the API and frontend. |
| `npm test` | Runs unit and HTTP integration tests. |
| `npm run build` | Builds the web app into `web/dist`. |
| `npm run test:e2e` | Runs Playwright browser tests. Build first and run `npx playwright install chromium` once. |
| `npm start` | Serves the API and built web app on one port. |
| `npm run db:seed` | Adds or refreshes fictional demo data. Safe to rerun. |
| `npm run db:reset` | Deletes the configured database and uploads, then reseeds. Use only on disposable local data. |

## Deployment

**Vercel** serves the React frontend and forwards `/api/*` to **Render**. Render runs the Node API and stores SQLite data and uploaded files on a persistent disk at `/data`.

1. Create the Render service from [the Blueprint](render.yaml). Configure server-side values there, including the Gemini API key and Google OAuth client ID where needed.
2. Import the repository in Vercel. [The Vercel config](vercel.json) builds the site and rewrites API requests. Update the rewrite if your Render service has a different hostname.
3. Check the [API health endpoint](https://rebook-nine-phi.vercel.app/api/health) and confirm that the Google OAuth client lists the deployed frontend origin.

`DEMO_MODE=1` enables fictional profiles for the hackathon. Optional creator publishing review uses `CREATOR_REVIEW_ENABLED=1` and comma-separated regular account IDs in `CREATOR_REVIEWER_IDS`. Reviewers use `/app/review-queue`. With creator permission, reviewers can request a Gemini transcript, English translation and suggested flags for supported video samples. A person makes the decision. Review samples stay private.

## Repository guide

| Path | Contents |
|---|---|
| [`web/`](web/) | React and TypeScript frontend built with Vite. |
| [`api/`](api/) | HTTP routes, business rules, and adapters for SQLite, file storage and Gemini. |
| [`db/`](db/) | Schema migrations and fictional demo seeds. |
| [`tests/`](tests/) | Unit, HTTP integration and Playwright browser tests. |
| [`docs/rebook/`](docs/rebook/) | System analysis and design, design guidelines, pilot proposal, and demo script. |
