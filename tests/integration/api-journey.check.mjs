import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { once } from "node:events";
import test from "node:test";
import { openDb } from "../../api/adapters/db.ts";
import { createMemoryStore } from "../../api/adapters/storage.ts";
import { disabledAi } from "../../api/adapters/ai/gemini.ts";
import { loadConfig } from "../../api/config.mjs";
import { createApp } from "../../api/server.mjs";
import { seed } from "../../db/seeds/seed.mjs";
import { png, saIdNumber } from "../helpers/fixtures.mjs";

const quietLog = { warn() {}, error: console.error };
const sha256 = (buffer) => createHash("sha256").update(buffer).digest("hex");
const tomorrow = () => new Date(Date.now() + 86400000).toISOString().slice(0, 10);

async function startApp(t, { demoMode = true, overrides = {}, ai = disabledAi } = {}) {
  const db = openDb(":memory:");
  const store = createMemoryStore();
  await seed(db, store);
  const config = loadConfig({ demoMode, webDist: "does-not-exist", ...overrides });
  const server = createApp({ config, db, store, ai, log: quietLog });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;

  /** A browser-like client that keeps its session cookie. */
  function client(defaults = {}) {
    let cookie = "";
    async function call(path, { method = "GET", json, body, headers = {}, status } = {}) {
      headers = { ...defaults, ...headers };
      const response = await fetch(base + path, {
        method,
        headers: {
          ...(method !== "GET" ? { "x-requested-with": "rebook" } : {}),
          ...(cookie ? { cookie } : {}),
          ...(json !== undefined ? { "content-type": "application/json" } : {}),
          ...headers,
        },
        body: json !== undefined ? JSON.stringify(json) : body,
      });
      const setCookie = response.headers.get("set-cookie");
      if (setCookie) cookie = setCookie.split(";")[0];
      const type = response.headers.get("content-type") ?? "";
      const data = response.status === 204 ? undefined
        : type.includes("json") ? await response.json() : Buffer.from(await response.arrayBuffer());
      if (status !== undefined) assert.equal(response.status, status, `${method} ${path}: ${JSON.stringify(data)}`);
      return { status: response.status, data, headers: response.headers };
    }
    return {
      call,
      get: (path, status = 200) => call(path, { status }).then((r) => r.data),
      post: (path, json, status = 200) => call(path, { method: "POST", json: json ?? {}, status }).then((r) => r.data),
      put: (path, json, status = 200) => call(path, { method: "PUT", json, status }).then((r) => r.data),
      upload: (path, bytes, status = 201) => call(path, {
        method: "POST", body: bytes, headers: { "content-type": "application/octet-stream" }, status,
      }).then((r) => r.data),
      demo: async (userId) => call("/api/auth/demo", { method: "POST", json: { userId }, status: 200 }).then((r) => r.data),
    };
  }
  return { base, client };
}

/** Email + phone codes (demo mode returns them, standing in for an inbox and SMS). */
async function verifyContact(user) {
  const email = await user.post("/api/trust/contact/email/send", {});
  await user.post("/api/trust/contact/email/confirm", { code: email.demoCode });
  const phone = await user.post("/api/trust/contact/phone/send", { phone: "082 555 0101" });
  await user.post("/api/trust/contact/phone/confirm", { code: phone.demoCode });
}

/** Contact, then ID (number + two photos), approved by a signed-in admin. */
async function verifyId(user, admin, idNumber) {
  await verifyContact(user);
  const started = await user.post("/api/trust/person", { legalName: "Test Person", idNumber, consent: true }, 201);
  await user.upload(`/api/trust/verifications/${started.id}/documents/id_document`, png(4), 200);
  await user.upload(`/api/trust/verifications/${started.id}/documents/selfie`, png(5), 200);
  await user.post(`/api/trust/verifications/${started.id}/submit`);
  await admin.post(`/api/admin/verifications/${started.id}/decision`, { decision: "approved" });
}

async function registerAndAccept(client, details) {
  const account = await client.post("/api/auth/signup", details, 201);
  return client.post("/api/auth/terms", { agreed: true, version: account.requiredTermsVersion });
}

test("the core journey: sign up, Vault, Hub, Studio, book, deliver, approve, earnings", async (t) => {
  const { client } = await startApp(t);

  // 1. A new creator signs up and lands signed in.
  const creator = client();
  await creator.get("/api/auth/me", 401);
  const me = await registerAndAccept(creator, {
    email: "zinhle@example.com", password: "a-good-password", displayName: "Zinhle", accountType: "creator",
  });
  assert.deepEqual(me.roles, ["creator"]);
  assert.equal(me.creatorHandle, null);

  // 2. Vault: upload an original and see its fingerprint.
  const original = png(7);
  const asset = await creator.upload("/api/vault/assets?filename=shoot.png&project=Launch", original);
  assert.equal(asset.sha256, sha256(original));
  const downloaded = await creator.call(`/api/vault/assets/${asset.id}/download`, { status: 200 });
  assert.equal(sha256(downloaded.data), asset.sha256);

  // 3. Creator Hub: profile, portfolio item with permission, a service, publish.
  await creator.put("/api/hub/profile", {
    handle: "zinhle-shoots", displayName: "Zinhle", discipline: "Photographer", location: "Pretoria", bio: "Hello", links: [],
  });
  await creator.post("/api/hub/items", { vaultAssetId: asset.id, title: "Launch day" }, 201);
  const hubView = await creator.get("/api/hub");
  const [item] = hubView.items;
  assert.equal(item.published, false);
  await creator.post(`/api/hub/items/${item.id}/publish`, { permissionConfirmed: false }, 422);
  await creator.post(`/api/hub/items/${item.id}/publish`, { permissionConfirmed: true });
  const serviceInput = {
    title: "Event coverage", priceCents: 150000, deliverables: "40 edited photos", usageRights: "Social media", published: true,
  };
  await creator.post("/api/hub/services", serviceInput, 422); // services need a verified ID
  const admin = client();
  await admin.demo("demo-admin");
  await verifyId(creator, admin, saIdNumber("990315", "0077"));
  assert.equal((await creator.get("/api/trust/me")).level, 2);
  const service = await creator.post("/api/hub/services", serviceInput, 201);
  const visitor = client();
  await visitor.get("/api/public/creators/zinhle-shoots", 404);
  await creator.post("/api/hub/publish", { published: true });

  // 4. Anyone can see the public page and its published copy, signed out.
  const page = await visitor.get("/api/public/creators/zinhle-shoots");
  assert.equal(page.services[0].priceCents, 150000);
  const media = await visitor.call(page.items[0].mediaUrl, { status: 200 });
  assert.equal(media.headers.get("content-type"), "image/jpeg");
  assert.notEqual(sha256(media.data), asset.sha256); // a re-encoded copy, never the original
  assert.ok((await visitor.get("/api/public/creators")).some((card) => card.handle === "zinhle-shoots"));
  assert.equal(JSON.stringify(page).includes(asset.id), false);
  await visitor.get(`/api/vault/assets/${asset.id}`, 401);

  // 5. Studio AI (template fallback here): creator plan and business brief.
  const plan = await creator.post("/api/studio/drafts", {
    kind: "production_plan", input: { project: "Event shoot", goal: "Show the energy", platforms: ["Instagram"] },
  }, 201);
  assert.equal(plan.source, "template");
  await creator.post(`/api/studio/drafts/${plan.id}/approve`);

  const business = client();
  await registerAndAccept(business, {
    email: "owner@example.com", password: "a-good-password", displayName: "Owner", accountType: "business", businessName: "Bakery",
  });
  await business.post("/api/bookings", { handle: "zinhle-shoots", serviceId: service.id, deadline: tomorrow() }, 403); // verify contact first
  await verifyContact(business);
  const brief = await business.post("/api/studio/drafts", { kind: "brief", input: { product: "Bread", goal: "Footfall" } }, 201);
  await business.post("/api/bookings", { handle: "zinhle-shoots", serviceId: service.id, deadline: tomorrow(), briefId: brief.id }, 422);
  await business.post(`/api/studio/drafts/${brief.id}/approve`);

  // 6. Connect: the business books from the public page. The price comes from the server.
  const booking = await business.post("/api/bookings", {
    handle: "zinhle-shoots", serviceId: service.id, deadline: tomorrow(), briefId: brief.id,
    requirements: "Morning light", priceCents: 1,
  }, 201);
  assert.equal(booking.terms.feeCents, 150000);
  assert.equal(booking.brief.id, brief.id);
  const path = `/api/bookings/${booking.id}`;
  const creatorView = await creator.get(path);
  assert.deepEqual(creatorView.terms, booking.terms);
  assert.equal(creatorView.actions.accept, true);
  await business.post(`${path}/approve`, {}, 409);
  await business.post(`${path}/accept`, {}, 403);
  const accepted = await creator.post(`${path}/accept`);
  assert.equal(accepted.payment.status, "secured");
  assert.equal(accepted.payment.simulated, true);
  assert.equal(accepted.locked, true);

  // 7. Deliver through the Vault, request changes, redeliver, approve.
  const firstCut = Buffer.from("first cut");
  await business.upload(`${path}/deliver?filename=cut.zip`, firstCut, 403);
  const delivered = await creator.upload(`${path}/deliver?filename=cut-v1.zip&note=First%20cut`, firstCut, 200);
  assert.equal(delivered.status, "delivered");
  assert.equal(delivered.deliverables[0].sha256, sha256(firstCut));
  const vaultList = await creator.get("/api/vault/assets");
  assert.equal(vaultList.assets[0].bookingId, booking.id);
  const fetched = await business.call(`${path}/deliverables/${delivered.deliverables[0].id}`, { status: 200 });
  assert.equal(sha256(fetched.data), sha256(firstCut));
  await visitor.call(`${path}/deliverables/${delivered.deliverables[0].id}`, { status: 401 });
  await business.post(`${path}/request-changes`, { note: "" }, 422);
  await business.post(`${path}/request-changes`, { note: "Warmer colours" });
  await creator.upload(`${path}/deliver?filename=cut-v2.zip`, Buffer.from("second cut"), 200);
  const approved = await business.post(`${path}/approve`);
  assert.equal(approved.status, "approved");
  assert.equal(approved.settlement.chargeCents, 165000);

  // 8. Earnings: simulated payout = fee − 10% platform fee; the business sees what it paid.
  const earnings = await creator.get("/api/earnings");
  assert.equal(earnings.jobs.length, 1);
  assert.equal(earnings.jobs[0].creatorNetCents, 135000);
  assert.equal(earnings.jobs[0].status, "simulated");
  const csv = await creator.call("/api/earnings.csv", { status: 200 });
  assert.match(csv.data.toString(), /"total","simulated","","","","ZAR",150000,15000,0,135000,1/);
  await business.get("/api/earnings", 403);
  const payments = await business.get("/api/payments");
  assert.equal(payments.totals[0].simulatedChargeCents, 165000);
  assert.equal((await visitor.get("/api/public/creators/zinhle-shoots")).completedJobs, 1);
});

test("an individual client books and approves", async (t) => {
  const { client } = await startApp(t);
  const lerato = client();
  await lerato.demo("demo-lerato");
  const page = await client().get("/api/public/creators/thando-visuals");
  const booking = await lerato.post("/api/bookings", { handle: "thando-visuals", serviceId: page.services[0].id, deadline: tomorrow() }, 201);
  assert.equal(booking.requester.kind, "client");
  const thando = client();
  await thando.demo("demo-thando");
  await thando.post(`/api/bookings/${booking.id}/accept`);
  await thando.upload(`/api/bookings/${booking.id}/deliver?filename=photos.zip`, Buffer.from("photos"), 200);
  assert.equal((await lerato.post(`/api/bookings/${booking.id}/approve`)).status, "approved");
  const naledi = client();
  await naledi.demo("demo-naledi");
  await naledi.get(`/api/bookings/${booking.id}`, 403);
  assert.equal((await thando.get("/api/bookings")).length, 2); // plus the seeded, finished sample job
});

test("privacy and permissions are enforced over HTTP", async (t) => {
  const { client, base } = await startApp(t);
  const thando = client();
  await thando.demo("demo-thando");
  const thandoSeededAssets = (await thando.get("/api/vault/assets")).assets;
  const asset = await thando.upload("/api/vault/assets?filename=private.png", png(3));
  const naledi = client();
  await naledi.demo("demo-naledi");
  for (const suffix of ["", "/download", "/preview"]) {
    await naledi.get(`/api/vault/assets/${asset.id}${suffix}`, 404);
  }
  const nalediAssets = (await naledi.get("/api/vault/assets")).assets;
  const thandoAssetIds = new Set([asset.id, ...thandoSeededAssets.map((entry) => entry.id)]);
  assert.ok(nalediAssets.some((entry) => entry.filename === "studio-session.jpg"));
  assert.ok(nalediAssets.every((entry) => !thandoAssetIds.has(entry.id)));
  const cashier = client();
  await cashier.demo("demo-cashier");
  await cashier.get("/api/vault/assets", 403);
  await cashier.upload("/api/vault/assets?filename=x.txt", Buffer.from("x"), 403);
  await thando.upload("/api/vault/assets?filename=empty.txt", Buffer.alloc(0), 422);
  await thando.upload("/api/vault/assets?filename=big.bin", Buffer.alloc(5 * 1024 * 1024 + 1), 413);
  await thando.upload("/api/vault/assets?filename=x.jpg&publicationUrl=javascript:alert(1)", Buffer.from("x"), 422);
  const exported = await thando.call("/api/vault/export", { status: 200 });
  assert.match(exported.headers.get("content-disposition"), /^attachment/);
  const archive = exported.data;
  assert.deepEqual(archive.assets.map((entry) => entry.id).sort(), [...thandoAssetIds].sort());
  for (const entry of archive.assets) assert.equal(sha256(Buffer.from(entry.contentBase64, "base64")), entry.sha256);

  // CSRF: unsafe requests without the custom header are refused, even with a valid session.
  const forged = await fetch(base + "/api/hub/publish", { method: "POST", body: "{}", headers: { "content-type": "text/plain" } });
  assert.equal(forged.status, 403);
  // Signing out ends the session.
  await thando.post("/api/auth/signout", {}, 204);
  await thando.get("/api/auth/me", 401);
});

test("demo profiles can be turned off", async (t) => {
  const { client } = await startApp(t, { demoMode: false });
  const visitor = client();
  await visitor.get("/api/auth/demo-profiles", 404);
  await visitor.post("/api/auth/demo", { userId: "demo-thando" }, 404);
  assert.equal((await visitor.get("/api/config")).demoMode, false);
});

test("campaign add-on: one confirmed purchase per token, bonuses within the cap", async (t) => {
  const { client } = await startApp(t);
  const [manager, creator, cashier, otherCashier] = [client(), client(), client(), client()];
  await manager.demo("demo-dlamini");
  await creator.demo("demo-thando");
  await cashier.demo("demo-cashier");
  await otherCashier.demo("demo-other-cashier");
  const page = await client().get("/api/public/creators/thando-visuals");
  async function approvedBooking() {
    const booking = await manager.post("/api/bookings", { handle: "thando-visuals", serviceId: page.services[0].id, deadline: tomorrow() }, 201);
    await creator.post(`/api/bookings/${booking.id}/accept`);
    await creator.upload(`/api/bookings/${booking.id}/deliver?filename=p.zip`, Buffer.from("p"), 200);
    await manager.post(`/api/bookings/${booking.id}/approve`);
    return booking;
  }
  const booking = await approvedBooking();
  const campaign = await manager.post(`/api/bookings/${booking.id}/campaign`, {}, 201);
  const url = `/api/campaigns/${campaign.id}`;
  const { token } = await manager.post(`${url}/tokens`, {}, 201);
  await manager.post(`${url}/shown`, { token }, 204);
  assert.equal((await manager.get(`${url}/results`)).unconfirmedShownCount, 1);
  const purchase = { token, saleCents: 8000 };
  await otherCashier.post(`${url}/confirm`, purchase, 403);
  const confirmed = await cashier.post(`${url}/confirm`, purchase);
  assert.deepEqual(await cashier.post(`${url}/confirm`, purchase), confirmed);
  await cashier.post(`${url}/confirm`, { ...purchase, saleCents: 9000 }, 409);
  const results = await manager.get(`${url}/results`);
  assert.equal(results.confirmedCount, 1);
  assert.equal(results.attributedSalesCents, 8000);
  assert.equal(results.unconfirmedShownCount, 0);

  const influencer = await approvedBooking();
  const lane = await manager.post(`/api/bookings/${influencer.id}/campaign?lane=influencer`, {}, 201);
  for (let index = 0; index < 11; index++) {
    const issued = await manager.post(`/api/campaigns/${lane.id}/tokens`, {}, 201);
    const result = await cashier.post(`/api/campaigns/${lane.id}/confirm`, { token: issued.token, saleCents: 8000 });
    assert.equal(result.bonusCents, index < 10 ? 2000 : 0);
  }
  const summary = await manager.get(`/api/campaigns/${lane.id}/results`);
  assert.equal(summary.bonusSpendCents, 22000);
  const job = (await creator.get("/api/earnings")).jobs.find((entry) => entry.bookingId === influencer.id);
  assert.equal(job.campaignBonusCents, 20000);
  assert.equal(job.campaignBonusNetCents, 18000);
});

test("fictional creator profiles use the provided demo portraits and portfolio photos", async (t) => {
  const { client } = await startApp(t);
  const visitor = client();
  const profiles = await visitor.get("/api/auth/demo-profiles");
  assert.equal(profiles.length, 8); // includes Sizwe, the demo Academy learner
  assert.equal(profiles.find((p) => p.userId === "demo-thando").avatarUrl, "/assets/avatars/thando-mokoena.jpg");
  assert.equal(profiles.find((p) => p.userId === "demo-other-cashier").avatarUrl, "/assets/avatars/kasi-corner-cashier.jpg");
  const thando = client();
  await thando.demo("demo-thando");
  const page = await visitor.get("/api/public/creators/thando-visuals");
  assert.equal(page.avatarUrl, "/assets/avatars/thando-mokoena.jpg");
  assert.equal(page.items.length, 4);
  assert.ok(page.items.some((item) => item.title === "Kota product shoot"));
  assert.ok(page.items.every((item) => item.caption.includes("AI-generated")));
  const assets = (await thando.get("/api/vault/assets")).assets.filter((asset) => !asset.bookingId);
  assert.equal(assets.length, 4);
  assert.ok(assets.every((asset) => asset.filename.endsWith(".jpg")));
  const naledi = client();
  await naledi.demo("demo-naledi");
  const audioPage = await visitor.get("/api/public/creators/naledi-sound");
  assert.equal(audioPage.avatarUrl, "/assets/avatars/naledi-khumalo.jpg");
  assert.equal(audioPage.items.length, 3);
  assert.ok(audioPage.items.some((item) => item.title === "Audio editing"));
  assert.ok((await naledi.get("/api/vault/assets")).assets.some((asset) => asset.filename === "studio-session.jpg"));
});

test("Studio drafts are limited per user per hour", async (t) => {
  const { client } = await startApp(t, { overrides: { studioDraftsPerHour: 2 } });
  const thando = client();
  await thando.demo("demo-thando");
  const draft = { kind: "production_plan", input: { project: "Shoot", goal: "Grow" } };
  await thando.post("/api/studio/drafts", draft, 201);
  await thando.post("/api/studio/drafts", draft, 201);
  const limited = await thando.call("/api/studio/drafts", { method: "POST", json: draft, status: 429 });
  assert.match(limited.data.message, /lot of drafts/);
  const naledi = client();
  await naledi.demo("demo-naledi");
  await naledi.post("/api/studio/drafts", draft, 201); // a different user has their own allowance
});

test("behind a proxy, sign-in limits count each visitor, not the proxy", async (t) => {
  const { client } = await startApp(t, { overrides: { trustProxy: true } });
  const attempt = (ip, status) => client({ "x-forwarded-for": `${ip}, 10.0.0.1` })
    .call("/api/auth/signin", { method: "POST", json: { email: `${ip}@example.com`, password: "wrong-password" }, status });
  for (let index = 0; index < 10; index++) await attempt("198.51.100.7", 401);
  await attempt("198.51.100.7", 429);
  await attempt("203.0.113.9", 401); // another visitor behind the same proxy is unaffected
});

test("verification documents and decisions are admin-only over HTTP", async (t) => {
  const { client } = await startApp(t);
  const person = client();
  await registerAndAccept(person, { email: "kyc@example.com", password: "a-good-password", displayName: "K", accountType: "client" });
  await verifyContact(person);
  const started = await person.post("/api/trust/person", { legalName: "K Person", idNumber: saIdNumber("010101", "0555"), consent: true }, 201);
  await person.upload(`/api/trust/verifications/${started.id}/documents/id_document`, png(6), 200);
  await person.upload(`/api/trust/verifications/${started.id}/documents/selfie`, png(7), 200);
  await person.post(`/api/trust/verifications/${started.id}/submit`);

  const creator = client();
  await creator.demo("demo-thando");
  await creator.get("/api/admin/verifications", 403);
  await creator.call(`/api/admin/verifications/${started.id}/documents/selfie`, { status: 403 });
  await creator.post(`/api/admin/verifications/${started.id}/decision`, { decision: "approved" }, 403);
  await client().get("/api/admin/verifications", 401);

  const admin = client();
  await admin.demo("demo-admin");
  const queue = await admin.get("/api/admin/verifications");
  assert.equal(queue.length, 1);
  assert.equal(queue[0].accountName, "K");
  const selfie = await admin.call(`/api/admin/verifications/${started.id}/documents/selfie`, { status: 200 });
  assert.equal(selfie.headers.get("content-type"), "image/png");
  await admin.post(`/api/admin/verifications/${started.id}/decision`, { decision: "rejected" }, 422); // needs a reason
  await admin.post(`/api/admin/verifications/${started.id}/decision`, { decision: "rejected", reason: "Selfie doesn't match the ID photo." });
  await admin.call(`/api/admin/verifications/${started.id}/documents/selfie`, { status: 404 }); // deleted
  const status = await person.get("/api/trust/me");
  assert.equal(status.identity.status, "rejected");
  assert.equal(status.identity.reason, "Selfie doesn't match the ID photo.");

  // Seeded demo accounts arrive verified; the car wash is a verified business.
  const thandoPage = await client().get("/api/public/creators/thando-visuals");
  assert.equal(thandoPage.idVerified, true);
  const manager = client();
  await manager.demo("demo-dlamini");
  assert.equal((await manager.get("/api/trust/me")).businessVerified, true);
});

test("Google sign-in uses the public client ID and requires a credential before creating a session", async (t) => {
  const googleClientId = "test.apps.googleusercontent.com";
  const { client } = await startApp(t, { overrides: { googleClientId } });
  const visitor = client();
  assert.equal((await visitor.get("/api/config")).googleClientId, googleClientId);
  await visitor.post("/api/auth/google", { subject: "unverified", accountType: "creator" }, 422);
  await visitor.get("/api/auth/me", 401);
});

test("creator review keeps a video private and only a reviewer can unlock publishing", async (t) => {
  const reviewerIds = [];
  const { client } = await startApp(t, {
    overrides: { creatorReviewEnabled: true, reviewerIds },
    ai: {
      enabled: true,
      async generateJson(_prompt, _schema, media) {
        assert.equal(media.mimeType, "video/mp4");
        return { segments: [{ timestamp: "00:03", original: "Sawubona", english: "Hello", uncertainty: "", flag: "" }] };
      },
    },
  });
  const creator = client();
  const reviewer = client();
  const visitor = client();
  const credentials = { password: "a-good-password", displayName: "Test user" };
  await registerAndAccept(creator, { ...credentials, email: "creator@example.com", accountType: "creator" });
  const reviewerAccount = await registerAndAccept(reviewer, { ...credentials, email: "reviewer@example.com", accountType: "client" });
  reviewerIds.push(reviewerAccount.userId);
  await creator.put("/api/hub/profile", { handle: "test-creator", displayName: "Test user", discipline: "Video" });
  await creator.post("/api/hub/publish", { published: true }, 403);
  const sample = Buffer.from("0000ftypisom");
  const asset = await creator.upload("/api/vault/assets?filename=sample.mp4", sample);
  const review = await creator.post("/api/creator-review", {
    craft: "Video", goal: "Build a portfolio", offer: "Film promotional clips",
    rulesAccepted: true, assetId: asset.id, aiConsent: true,
  }, 201);
  assert.equal(review.status, "pending");
  await visitor.get("/api/public/creators/test-creator", 404);
  await creator.get("/api/creator-review/queue", 403);
  const path = `/api/creator-review/queue/${review.id}`;
  await visitor.get(`${path}/sample`, 401);
  assert.deepEqual(await reviewer.get(`${path}/sample`), sample);
  const analyzed = await reviewer.post(`${path}/analyze`);
  assert.equal(analyzed.analysis[0].english, "Hello");
  assert.equal(analyzed.status, "pending");
  await creator.post(`${path}/decision`, { status: "approved" }, 403);
  await reviewer.post(`${path}/decision`, { status: "approved" }, 204);
  await reviewer.get(`${path}/sample`, 404);
  assert.equal((await creator.get("/api/creator-review")).status, "approved");
  await creator.post("/api/hub/publish", { published: true });
  assert.deepEqual((await visitor.get("/api/public/creators/test-creator")).items, []);
});

test("marketplace: a verified business posts a job, hires an applicant, and reviews the finished work", async (t) => {
  const { client } = await startApp(t);
  const visitor = client();
  const manager = client();
  await manager.demo("demo-dlamini");
  const naledi = client();
  await naledi.demo("demo-naledi");

  const { categories, provinces } = await visitor.get("/api/catalog");
  assert.ok(categories.some((category) => category.id === "audio"));
  assert.equal(provinces.length, 9);

  const job = await manager.post("/api/jobs", {
    title: "Radio jingle for our car wash", category: "audio", province: "KwaZulu-Natal", description: "A 20-second jingle.",
    budgetCents: 90000, deadline: tomorrow(), deliverables: "One 20s jingle, WAV and MP3", usageRights: "Radio and social, 12 months",
  }, 201);
  await naledi.post("/api/jobs", { title: "x" }, 403); // creators can't post jobs
  await visitor.get("/api/jobs", 401);
  assert.ok((await naledi.get("/api/jobs?category=audio")).some((entry) => entry.id === job.id));
  assert.ok(!(await naledi.get("/api/jobs?category=photography")).some((entry) => entry.id === job.id));

  // A new, unverified creator can't apply; verified Naledi can, once.
  const newcomer = client();
  await registerAndAccept(newcomer, { email: "new@example.com", password: "a-good-password", displayName: "New", accountType: "creator" });
  await newcomer.post(`/api/jobs/${job.id}/applications`, { note: "Hi", quoteCents: 50000 }, 403);
  const application = await naledi.post(`/api/jobs/${job.id}/applications`, { note: "Jingles are my favourite.", quoteCents: 85000 }, 201);
  await naledi.post(`/api/jobs/${job.id}/applications`, { note: "Again", quoteCents: 1 }, 409);
  assert.equal((await naledi.get("/api/applications/mine"))[0].jobTitle, "Radio jingle for our car wash");

  const managerView = await manager.get(`/api/jobs/${job.id}`);
  assert.equal(managerView.viewerRole, "business");
  assert.equal(managerView.applications[0].creator.handle, "naledi-sound");
  assert.equal(managerView.applications[0].creator.idVerified, true);
  assert.equal(managerView.applications[0].creator.rating, 5); // from the seeded sample job
  assert.deepEqual((await naledi.get(`/api/jobs/${job.id}`)).applications, []);

  await naledi.post(`/api/applications/${application.id}/hire`, {}, 403);
  const { bookingId } = await manager.post(`/api/applications/${application.id}/hire`, {}, 201);
  const path = `/api/bookings/${bookingId}`;
  const booking = await naledi.get(path);
  assert.equal(booking.terms.feeCents, 85000);
  assert.equal(booking.requester.name, "Dlamini Car Wash");
  await naledi.post(`${path}/accept`);
  await naledi.upload(`${path}/deliver?filename=jingle.wav`, Buffer.from("jingle"), 200);
  await manager.post(`${path}/review`, { rating: 5 }, 409); // not approved yet
  const approved = await manager.post(`${path}/approve`);
  assert.equal(approved.actions.review, true);
  const reviewed = await manager.post(`${path}/review`, { rating: 4, comment: "Catchy. Customers hum it." }, 201);
  assert.equal(reviewed.review.rating, 4);
  assert.equal(reviewed.actions.review, false);
  await manager.post(`${path}/review`, { rating: 5 }, 409);
  assert.equal((await naledi.get(path)).actions.replyToReview, true);
  const replied = await naledi.post(`${path}/review/reply`, { reply: "Thank you!" });
  assert.equal(replied.review.reply, "Thank you!");

  const page = await visitor.get("/api/public/creators/naledi-sound");
  assert.equal(page.reviews.count, 2);
  assert.equal(page.reviews.average, 4.5);
  assert.equal(page.category, "audio");

  // Directory filters.
  const handles = async (query) => (await visitor.get(`/api/public/creators?${query}`)).map((card) => card.handle);
  assert.deepEqual(await handles("category=audio"), ["naledi-sound"]);
  assert.deepEqual(await handles("province=Gauteng"), ["thando-visuals"]);
  assert.deepEqual(await handles("maxPriceCents=60000"), ["thando-visuals"]);
  assert.deepEqual(await handles("q=naledi"), ["naledi-sound"]);
  const card = (await visitor.get("/api/public/creators?category=audio"))[0];
  assert.equal(card.reviewCount, 2);
  assert.equal(card.completedJobs, 2);
});

test("an admin can hide reported work without taking down the creator's profile or Vault original", async (t) => {
  const { client } = await startApp(t);
  const creator = client();
  const reporter = client();
  const admin = client();
  const visitor = client();
  await creator.demo("demo-thando");
  await reporter.demo("demo-lerato");
  await admin.demo("demo-admin");
  const profileUrl = "/api/public/creators/thando-visuals";
  const profile = await visitor.get(profileUrl);
  const item = profile.items[0];
  const request = {
    handle: profile.handle, itemId: item.id, reason: "stolen_work",
    details: "Compare the two images.", evidenceUrl: "https://example.com/original",
  };
  await creator.post("/api/reports", request, 403);
  await reporter.post("/api/reports", { ...request, evidenceUrl: "javascript:alert(1)" }, 422);
  const report = await reporter.post("/api/reports", request, 201);
  await reporter.post("/api/reports", request, 409);
  await reporter.get("/api/admin/reports", 403);
  await visitor.get(item.mediaUrl);
  const queued = (await admin.get("/api/admin/reports")).find((entry) => entry.id === report.id);
  assert.equal(queued.evidenceUrl, request.evidenceUrl);
  const resolve = `/api/admin/reports/${report.id}/resolve`;
  await admin.post(resolve, { outcome: "hidden" }, 422);
  await admin.post(resolve, { outcome: "hidden", note: "The original and supporting evidence match." });
  await visitor.get(item.mediaUrl, 404);
  assert.deepEqual((await visitor.get(profileUrl)).items.map(({ id }) => id), profile.items.slice(1).map(({ id }) => id));
  const privateItem = (await creator.get("/api/hub")).items.find(({ id }) => id === item.id);
  await creator.get(`/api/vault/assets/${privateItem.vaultAssetId}`);
  await creator.post(`/api/hub/items/${item.id}/publish`, { permissionConfirmed: true }, 403);
  await creator.post("/api/hub/items", {
    vaultAssetId: privateItem.vaultAssetId, title: "Same image", permissionConfirmed: true,
  }, 403);
  const decision = (await admin.get("/api/admin/reports?status=resolved")).find((entry) => entry.id === report.id);
  assert.equal(decision.decisionNote, "The original and supporting evidence match.");
});

test("AI matching: job suggestions skip applicants, invites reach the creator, and 'find me a creator' drafts a job", async (t) => {
  const { client } = await startApp(t);
  const manager = client();
  await manager.demo("demo-dlamini");
  const naledi = client();
  await naledi.demo("demo-naledi");

  // The seeded valet-bay job already has Thando's application, so Thando isn't suggested again.
  const seeded = (await manager.get("/api/jobs?mine=1")).find((job) => job.title === "Photos for our new valet bay");
  const forSeeded = await manager.post(`/api/jobs/${seeded.id}/suggestions`);
  assert.equal(forSeeded.source, "ranked"); // AI is off in tests
  assert.ok(!forSeeded.matches.some((match) => match.handle === "thando-visuals"));

  const job = await manager.post("/api/jobs", {
    title: "Podcast trailer", category: "audio", province: "KwaZulu-Natal", description: "A 60-second trailer for our new show.",
    budgetCents: 100000, deadline: tomorrow(), deliverables: "One 60s trailer", usageRights: "Podcast platforms",
  }, 201);
  await naledi.post(`/api/jobs/${job.id}/suggestions`, {}, 403);
  const suggestions = await manager.post(`/api/jobs/${job.id}/suggestions`);
  assert.equal(suggestions.matches[0].handle, "naledi-sound");
  assert.match(suggestions.matches[0].reason, /ID verified/);
  assert.equal(suggestions.matches[0].invited, false);

  await manager.post(`/api/jobs/${job.id}/invites`, { handle: "naledi-sound" }, 201);
  assert.equal((await manager.post(`/api/jobs/${job.id}/suggestions`)).matches[0].invited, true);
  assert.deepEqual((await naledi.get("/api/invitations")).map((entry) => entry.id), [job.id]);
  assert.equal((await naledi.get(`/api/jobs/${job.id}`)).invited, true);

  // Find me a creator: signed-in only, needs a description or category.
  await client().post("/api/match", { text: "A jingle" }, 401);
  await manager.post("/api/match", { text: "" }, 422);
  const found = await manager.post("/api/match", { text: "A jingle for our car wash radio ad", category: "audio" });
  assert.equal(found.matches[0].handle, "naledi-sound");
  assert.equal(found.job.description, "A jingle for our car wash radio ad");
});

test("AI matching uses Gemini's order and reasons when it answers", async (t) => {
  const ai = {
    enabled: true,
    async generateJson(prompt) {
      assert.match(prompt, /naledi-sound/);
      return {
        matches: [{ handle: "naledi-sound", reason: "Produces podcasts and jingles; 5-star review for clean audio." }],
        job: { title: "Car wash radio jingle", description: "A catchy 20-second jingle.", deliverables: "WAV and MP3", usageRights: "Radio, 12 months" },
      };
    },
  };
  const { client } = await startApp(t, { ai });
  const lerato = client();
  await lerato.demo("demo-lerato");
  const found = await lerato.post("/api/match", { text: "A jingle", category: "audio" });
  assert.equal(found.source, "ai");
  assert.equal(found.matches[0].reason, "Produces podcasts and jingles; 5-star review for clean audio.");
  assert.equal(found.job.title, "Car wash radio jingle");
});

test("Academy: a learner enrols, submits the practical task to their Vault, passes, and the badge shows on their Hub", async (t) => {
  const { client } = await startApp(t);
  const visitor = client();
  const catalogue = await visitor.get("/api/academy/courses");
  assert.deepEqual(catalogue.map((course) => course.title).sort(), ["Podcast audio basics", "Product photos with your phone"]);
  const audio = catalogue.find((course) => course.category === "audio");
  assert.equal(audio.instructorName, "Naledi Khumalo");
  const outline = await visitor.get(`/api/academy/courses/${audio.id}`);
  assert.equal(outline.lessons.length, 4);
  assert.equal(outline.lessons[0].body, ""); // lesson text is for enrolled learners
  await visitor.post(`/api/academy/courses/${audio.id}/enrol`, {}, 401);

  const learner = client();
  const me = await registerAndAccept(learner, { email: "learn@example.com", password: "a-good-password", displayName: "Zanele Learner", accountType: "learner" });
  assert.deepEqual(me.roles, ["learner", "creator"]);
  const enrolled = await learner.post(`/api/academy/courses/${audio.id}/enrol`);
  assert.match(enrolled.lessons[0].body, /Echo ruins more podcasts/);
  const path = `/api/academy/courses/${audio.id}`;
  await learner.upload(`${path}/submission?filename=intro.mp3`, Buffer.from("audio"), 409); // lessons first
  for (const lesson of enrolled.lessons) await learner.post(`${path}/lessons/${lesson.id}/complete`);
  const submission = await learner.upload(`${path}/submission?filename=intro.mp3&note=First%20try`, Buffer.from("first take"), 201);
  assert.equal((await learner.get("/api/vault/assets")).assets[0].project, "Academy: Podcast audio basics");

  // Naledi (the instructor) gives feedback; only she can see the file.
  const naledi = client();
  await naledi.demo("demo-naledi");
  const thando = client();
  await thando.demo("demo-thando");
  await thando.call(`/api/academy/submissions/${submission.id}/file`, { status: 404 });
  const teaching = await naledi.get(`/api/teach/courses/${audio.id}`);
  assert.equal(teaching.submissions[0].learnerName, "Zanele Learner");
  assert.equal((await naledi.call(`/api/academy/submissions/${submission.id}/file`, { status: 200 })).data.toString(), "first take");
  await naledi.post(`/api/teach/submissions/${submission.id}/review`, { decision: "needs_work" }, 422);
  await naledi.post(`/api/teach/submissions/${submission.id}/review`, { decision: "needs_work", feedback: "Too much echo. Try the duvet trick." });
  await learner.upload(`${path}/submission?filename=intro-v2.mp3`, Buffer.from("second take"), 201);
  await naledi.post(`/api/teach/submissions/${submission.id}/review`, { decision: "passed", feedback: "Clear and warm. Well done." });

  const dashboard = await learner.get("/api/academy/me");
  assert.equal(dashboard.courses[0].progress.submission.status, "passed");
  assert.deepEqual(dashboard.badges.map((badge) => badge.title), ["Podcast audio basics"]);

  // The badge shows on the learner's public Hub and in the Academy graduates filter.
  await learner.put("/api/hub/profile", { handle: "zanele-learns", displayName: "Zanele Learner", discipline: "Podcast editor", bio: "Learning audio.", links: [] });
  await learner.post("/api/hub/publish", { published: true });
  const hub = await visitor.get("/api/public/creators/zanele-learns");
  assert.equal(hub.badges[0].instructorName, "Naledi Khumalo");
  assert.deepEqual((await visitor.get("/api/public/creators?academy=1")).map((card) => card.handle), ["zanele-learns"]);

  // The seeded learner's task is waiting for Thando.
  const thandoCourses = await thando.get("/api/teach/courses");
  assert.equal(thandoCourses.canTeach, true);
  assert.equal(thandoCourses.courses[0].awaitingFeedback, 1);
});

test("Academy: teaching needs a track record, and every course is reviewed by an admin first", async (t) => {
  const { client } = await startApp(t);
  const course = {
    title: "Vertical video for small shops", category: "videography", summary: "Shoot and cut a 30-second vertical promo.",
    taskTitle: "Make a 30-second promo", taskBrief: "Film a local shop and cut a 30-second vertical video.", rubric: ["Steady shots", "Clear captions"],
    lessons: [{ title: "Plan five shots", body: "Wide, medium, detail, people, logo." }],
  };
  const newcomer = client();
  await registerAndAccept(newcomer, { email: "new-teacher@example.com", password: "a-good-password", displayName: "New", accountType: "creator" });
  assert.equal((await newcomer.get("/api/teach/courses")).canTeach, false);
  await newcomer.post("/api/teach/courses", course, 403);

  const thando = client();
  await thando.demo("demo-thando");
  const draft = await thando.post("/api/teach/courses", course, 201);
  await thando.post(`/api/teach/courses/${draft.id}/submit`, { rightsDeclared: false }, 422);
  await thando.post(`/api/teach/courses/${draft.id}/submit`, { rightsDeclared: true });
  await client().get(`/api/academy/courses/${draft.id}`, 404); // not public yet

  await thando.get("/api/admin/courses", 403);
  await thando.post(`/api/admin/courses/${draft.id}/decision`, { decision: "approved" }, 403);
  const admin = client();
  await admin.demo("demo-admin");
  const queue = await admin.get("/api/admin/courses");
  assert.deepEqual(queue.map((entry) => entry.title), ["Vertical video for small shops"]);
  assert.equal((await admin.get(`/api/admin/courses/${draft.id}`)).lessons[0].body, "Wide, medium, detail, people, logo.");
  await admin.post(`/api/admin/courses/${draft.id}/decision`, { decision: "approved" });
  assert.equal((await client().get(`/api/academy/courses/${draft.id}`)).course.status, "published");

  await admin.post("/api/admin/instructors", { handle: "nobody" }, 404);
});

test("regular accounts must accept the current terms before using the workspace", async (t) => {
  const { client } = await startApp(t);
  const creator = client();
  const credentials = { email: "terms@example.com", password: "a-good-password" };
  const account = await creator.post("/api/auth/signup", { ...credentials, displayName: "Creator", accountType: "creator" }, 201);
  const version = account.requiredTermsVersion;
  assert.ok(version);
  const blocked = await creator.get("/api/hub", 403);
  assert.equal(blocked.code, "TERMS_REQUIRED");
  await creator.post("/api/auth/terms", { agreed: true, version: "old" }, 422);
  await creator.post("/api/auth/signout", {}, 204);
  await creator.get("/api/hub", 401);
  assert.equal((await creator.post("/api/auth/signin", credentials)).requiredTermsVersion, version);
  assert.equal((await creator.post("/api/auth/terms", { agreed: true, version })).requiredTermsVersion, null);
  await creator.get("/api/hub");
  await creator.post("/api/auth/signout", {}, 204);
  assert.equal((await creator.post("/api/auth/signin", credentials)).requiredTermsVersion, null);
});
