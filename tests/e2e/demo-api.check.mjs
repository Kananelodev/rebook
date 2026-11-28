import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import sharp from "sharp";
import { createDemoServer } from "../../api/routes/demo-server.mjs";

test("the mentored car-wash booking leads to one counted purchase", async (t) => {
  const server = createDemoServer({ studioGenerator: null });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/demo`;

  async function call(path, { method = "POST", token, body, status = 200 } = {}) {
    const response = await fetch(base + path, {
      method,
      headers: {
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...(body ? { "content-type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const json = response.status === 204 ? undefined : await response.json();
    assert.equal(response.status, status, JSON.stringify(json));
    return json;
  }

  const signIn = async (userId) =>
    (await call("/sessions", { body: { userId }, status: 201 })).token;
  const [manager, creator, mentor, cashier, otherCashier] = await Promise.all([
    "demo-dlamini", "demo-thando", "demo-naledi", "demo-cashier", "demo-other-cashier",
  ].map(signIn));
  const deadline = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  await call("/bookings", { body: { deadline }, status: 401 });
  const project = { goal: "Car wash campaign", equipment: "Phone", platforms: "Instagram", budgetCents: 50000 };
  const production = await call("/studio/drafts", {
    token: creator, body: { ...project, kind: "production-plan" }, status: 201,
  });
  assert.equal(production.source, "template");
  const planPath = `/studio/drafts/${production.id}`;
  await call(planPath, { method: "GET", token: mentor, status: 404 });
  const plan = await call(planPath, { method: "PUT", token: creator,
    body: { content: { ...production.content, captions: "Edited by the creator" } } });
  assert.equal(plan.content.captions, "Edited by the creator");
  assert.equal((await call(planPath + "/approve", { token: creator })).status, "approved");

  const studioBrief = await call("/studio/drafts", {
    token: manager, body: { ...project, kind: "brief" }, status: 201,
  });
  const bookingBody = { deadline, briefId: studioBrief.id };
  await call("/bookings", { token: manager, body: bookingBody, status: 409 });
  const briefPath = `/studio/drafts/${studioBrief.id}`;
  await call(briefPath, { method: "PUT", token: manager,
    body: { content: { ...studioBrief.content, deliverables: "Five edited car wash photos" } } });
  await call(briefPath + "/approve", { token: manager });
  const booking = await call("/bookings", { token: manager, body: bookingBody, status: 201 });
  assert.equal(booking.briefId, studioBrief.id);
  const path = `/bookings/${booking.id}`;
  await call(path + "/campaign", { token: manager, status: 409 });
  const earnings = () => call("/earnings", { method: "GET", token: creator });
  assert.deepEqual(await earnings(), { status: "simulated", jobs: [], totals: [] });
  await call(path + "/settlement", { method: "GET", token: manager, status: 409 });

  await call(path + "/accept", { token: creator });
  const file = { fileRef: "demo/car-wash-photos-v1" };
  await call(path + "/deliver", { token: creator, body: file, status: 409 });
  await call(path + "/approve-plan", { token: mentor });
  await call(path + "/review-work", { token: mentor, body: file });
  await call(path + "/deliver", { token: creator, body: file });
  await call(path + "/approve", { token: manager });

  const [job] = (await earnings()).jobs;
  assert.equal(job.bookingId, booking.id);
  assert.equal(job.status, "simulated");
  assert.equal(job.agreedFeeCents - job.creatorFeeCents - job.mentorShareCents, job.creatorNetCents);
  assert.equal(job.creatorNetCents, 36000);
  await call("/bookings", { token: manager, body: { deadline }, status: 201 });
  assert.equal((await earnings()).jobs.length, 1);
  assert.deepEqual(await call("/earnings", { method: "GET", token: mentor }),
    { status: "simulated", jobs: [], totals: [] });
  const csv = await fetch(base + "/earnings.csv", { headers: { authorization: `Bearer ${creator}` } });
  assert.equal(csv.status, 200);
  assert.match(csv.headers.get("content-disposition"), /^attachment/);
  assert.match(await csv.text(), /"total","simulated","","","","ZAR",50000,5000,9000,36000,1/);
  assert.equal((await fetch(base + "/earnings.csv")).status, 401);
  assert.equal((await fetch(base + "/earnings.csv", { headers: { authorization: `Bearer ${cashier}` } })).status, 403);
  assert.deepEqual(await call(path + "/settlement", { method: "GET", token: manager }), {
    status: "simulated", currency: "ZAR", agreedFeeCents: 50000, simulatedChargeCents: 55000,
  });
  await call(path + "/settlement", { method: "GET", token: otherCashier, status: 403 });


  const campaign = await call(path + "/campaign", { token: manager, status: 201 });
  const offerPath = `/campaigns/${campaign.id}`;
  const { token } = await call(offerPath + "/tokens", { status: 201 });
  await call(offerPath + "/shown", { body: { token }, status: 204 });
  const before = await call(offerPath + "/results", { method: "GET", token: manager });
  assert.equal(before.unconfirmedShownCount, 1);
  const body = { token, saleCents: 8000 };
  await call(offerPath + "/confirm", { token: otherCashier, body, status: 403 });
  const result = await call(offerPath + "/confirm", { token: cashier, body });
  assert.deepEqual(await call(offerPath + "/confirm", { token: cashier, body }), result);
  await call(offerPath + "/confirm", { token: cashier, body: { ...body, saleCents: 9000 }, status: 409 });
  const summary = await call(offerPath + "/results", { method: "GET", token: manager });
  assert.equal(summary.confirmedCount, 1);
  assert.equal(summary.attributedSalesCents, 8000);
  assert.equal(summary.unconfirmedShownCount, 0);
  assert.equal(summary.redemptions[0].id, result.id);
  assert.equal(summary.redemptions[0].bonusCents, 0);
  assert.deepEqual(summary.settlement, {
    status: "simulated", currency: "ZAR", businessChargeCents: 55000,
    creatorPoolCents: 45000, creatorNetCents: 36000,
    mentorShareCents: 9000, platformFeeCents: 10000,
  });

  // Keep the existing production-lane assertions and exercise the influencer lane separately.
  const influencerBooking = await call("/bookings", { token: manager, body: { deadline }, status: 201 });
  const influencerPath = `/bookings/${influencerBooking.id}`;
  await call(influencerPath + "/accept", { token: creator });
  await call(influencerPath + "/approve-plan", { token: mentor });
  await call(influencerPath + "/review-work", { token: mentor, body: file });
  await call(influencerPath + "/deliver", { token: creator, body: file });
  await call(influencerPath + "/approve", { token: manager });
  const influencer = await call(influencerPath + "/campaign?lane=influencer", { token: manager, status: 201 });
  const campaignUrl = `/campaigns/${influencer.id}`;
  for (let index = 0; index < 11; index++) {
    const { token: issued } = await call(campaignUrl + "/tokens", { status: 201 });
    const purchase = { token: issued, saleCents: 8000 };
    const confirmation = await call(campaignUrl + "/confirm", { token: cashier, body: purchase });
    assert.equal(confirmation.bonusCents, index < 10 ? 2000 : 0);
    if (index === 0) {
      assert.deepEqual(await call(campaignUrl + "/confirm", { token: cashier, body: purchase }), confirmation);
    }
  }
  const results = await call(campaignUrl + "/results", { method: "GET", token: manager });
  assert.equal(results.confirmedCount, 11);
  assert.equal(results.bonusSpendCents, 22000);
  assert.equal(results.settlement.businessChargeCents, 77000);
  assert.equal(results.settlement.creatorNetCents, 54000);
  assert.equal(results.settlement.platformFeeCents, 14000);
  const entries = await earnings();
  const campaignJob = entries.jobs.find(({ bookingId }) => bookingId === influencerBooking.id);
  assert.equal(campaignJob.campaignBonusCents, 20000);
  assert.equal(campaignJob.campaignBonusNetCents, 18000);
  assert.equal(campaignJob.creatorNetCents, 54000);
  const campaignCsv = await fetch(base + "/earnings.csv", { headers: { authorization: `Bearer ${creator}` } });
  assert.match(await campaignCsv.text(), /"total","simulated","","","","ZAR",100000,10000,18000,90000,2,20000,18000/);
  const managerSettlement = await call(influencerPath + "/settlement", { method: "GET", token: manager });
  assert.equal(managerSettlement.bonusSpendCents, 22000);
  assert.equal(managerSettlement.simulatedChargeCents, 77000);
});

test("the Creator Vault preserves original bytes and only serves them to the owner", async (t) => {
  const server = createDemoServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/demo`;

  async function signIn(userId) {
    const response = await fetch(base + "/sessions", {
      method: "POST", body: JSON.stringify({ userId }),
    });
    assert.equal(response.status, 201);
    return `Bearer ${(await response.json()).token}`;
  }

  const [owner, otherCreator, cashier] = await Promise.all(
    ["demo-thando", "demo-naledi", "demo-cashier"].map(signIn),
  );
  const raw = Buffer.from("abc");
  const collection = base + "/vault/assets";
  function upload(authorization, body = raw) {
    return fetch(collection + "?filename=original.txt", {
      method: "POST", headers: { authorization, "content-type": "application/octet-stream" }, body,
    });
  }

  assert.equal((await upload("")).status, 401);
  assert.equal((await upload(cashier)).status, 403);
  assert.equal((await upload(owner, Buffer.alloc(0))).status, 422);
  assert.equal((await upload(owner, Buffer.alloc(5 * 1024 * 1024 + 1))).status, 413);
  const created = await upload(owner);
  assert.equal(created.status, 201);
  const metadata = await created.json();
  assert.equal(metadata.filename, "original.txt");
  assert.equal(metadata.sizeBytes, 3);
  assert.equal(metadata.sha256, "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");

  const asset = collection + "/" + metadata.id;
  for (const url of [asset, asset + "/download"]) {
    assert.equal((await fetch(url, { headers: { authorization: otherCreator } })).status, 404);
  }
  const details = await fetch(asset, { headers: { authorization: owner } });
  assert.deepEqual(await details.json(), metadata);
  const download = await fetch(asset + "/download", { headers: { authorization: owner } });
  assert.equal(download.status, 200);
  assert.match(download.headers.get("content-disposition"), /^attachment/);
  assert.equal(download.headers.get("cache-control"), "no-store");
  assert.deepEqual(Buffer.from(await download.arrayBuffer()), raw);

  const tagged = await fetch(collection + "?filename=shoot.jpg&project=Car-wash%20shoot&version=v1" +
    "&publicationUrl=" + encodeURIComponent("https://example.com/post/1"), {
    method: "POST", headers: { authorization: owner, "content-type": "application/octet-stream" },
    body: Buffer.from("photo-bytes"),
  });
  assert.equal(tagged.status, 201);
  const taggedRecord = await tagged.json();
  assert.equal(taggedRecord.project, "Car-wash shoot");
  assert.equal(taggedRecord.publicationUrl, "https://example.com/post/1");
  const badLink = await fetch(collection + "?filename=x.jpg&publicationUrl=javascript:alert(1)", {
    method: "POST", headers: { authorization: owner, "content-type": "application/octet-stream" },
    body: raw,
  });
  assert.equal(badLink.status, 422);

  const list = async (authorization) => fetch(collection, { headers: { authorization } });
  const listed = await (await list(owner)).json();
  assert.match(listed.notice, /does not prove copyright ownership/);
  assert.deepEqual(listed.assets.map((entry) => entry.id), [taggedRecord.id, metadata.id]);
  assert.deepEqual((await (await list(otherCreator)).json()).assets, []);
  assert.equal((await list("")).status, 401);
  assert.equal((await list(cashier)).status, 403);

  const exported = await fetch(base + "/vault/export", { headers: { authorization: owner } });
  assert.equal(exported.status, 200);
  assert.match(exported.headers.get("content-disposition"), /^attachment; filename\*=UTF-8''rebook-vault-/);
  const archive = await exported.json();
  assert.equal(archive.assets.length, 2);
  const exportedOriginal = archive.assets.find((entry) => entry.id === metadata.id);
  assert.deepEqual(Buffer.from(exportedOriginal.contentBase64, "base64"), raw);
  assert.equal((await fetch(base + "/vault/export", { headers: { authorization: otherCreator } })).status, 200);
  assert.deepEqual((await (await fetch(base + "/vault/export", {
    headers: { authorization: otherCreator },
  })).json()).assets, []);
  assert.equal((await fetch(base + "/vault/export", { headers: { authorization: cashier } })).status, 403);
  assert.equal((await fetch(base + "/vault/export")).status, 401);
});

test("the demo server serves the web pages and nothing outside web/", async (t) => {
  const server = createDemoServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const origin = `http://127.0.0.1:${server.address().port}`;

  for (const [path, type] of [
    ["/", "text/html"], ["/vault", "text/html"],
    ["/web/features/vault/vault.js", "text/javascript"], ["/web/components/styles.css", "text/css"],
  ]) {
    const response = await fetch(origin + path);
    assert.equal(response.status, 200, path);
    assert.match(response.headers.get("content-type"), new RegExp("^" + type), path);
    assert.match(response.headers.get("content-security-policy"), /default-src 'self'/, path);
  }
  for (const path of [
    "/web/../package.json", "/web/%2e%2e/package.json", "/web/..%2fpackage.json",
    "/web/routes/README.md", "/web/missing.js", "/web/%E0%A4%A", "/api/routes/demo-server.mjs",
  ]) {
    assert.equal((await fetch(origin + path)).status, 404, path);
  }
});

test("Creator Hub publishes an expressly permitted copy of an owner's image", async (t) => {
  const server = createDemoServer();
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/demo`;

  async function signIn(userId) {
    const response = await fetch(base + "/sessions", {
      method: "POST", body: JSON.stringify({ userId }),
    });
    assert.equal(response.status, 201);
    return `Bearer ${(await response.json()).token}`;
  }

  const owner = await signIn("demo-thando");
  const stranger = await signIn("demo-naledi");
  const png = await sharp({
    create: { width: 640, height: 360, channels: 3, background: "#103c32" },
  }).png().toBuffer();
  const uploaded = await fetch(base + "/vault/assets?filename=sample.png", {
    method: "POST", headers: { authorization: owner, "content-type": "application/octet-stream" }, body: png,
  });
  assert.equal(uploaded.status, 201);
  const asset = await uploaded.json();
  const input = {
    assetId: asset.id, headline: "Photographer", location: "Johannesburg",
    title: "Car-wash photos", description: "A sample campaign.",
    service: "Five edited photos", priceRand: 500, publishPermission: true,
  };
  const submit = (method, authorization, body) => fetch(base + "/portfolio", {
    method, headers: { authorization, "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const publicPath = base + "/creators/thando";
  assert.equal((await submit("PUT", owner, { ...input, publishPermission: false })).status, 422);
  assert.equal((await submit("PUT", stranger, input)).status, 404);
  const preview = await submit("POST", owner, input);
  assert.equal(preview.status, 200, await preview.clone().text());
  const privateProfile = await preview.json();
  assert.match(privateProfile.imageUrl, /^data:image\/jpeg;base64,/);
  assert.equal((await fetch(publicPath)).status, 404);

  const published = await submit("PUT", owner, input);
  assert.equal(published.status, 200);
  const { imageUrl, ...profile } = await published.json();
  const publicResponse = await fetch(publicPath);
  assert.deepEqual(await publicResponse.json(), { ...profile, imageUrl });
  assert.deepEqual(profile, (({ imageUrl: _, ...details }) => details)(privateProfile));
  assert.equal(profile.priceRand, 500);
  assert.equal(Object.hasOwn(profile, "assetId"), false);

  const derivative = await fetch(new URL(imageUrl, base));
  assert.equal(derivative.headers.get("content-type"), "image/jpeg");
  const copy = Buffer.from(await derivative.arrayBuffer());
  assert.deepEqual(copy.subarray(0, 2), Buffer.from([255, 216]));
  assert.notDeepEqual(copy, png);
  assert.equal((await sharp(copy).metadata()).width, 480);
  const [client, otherClient, manager] = await Promise.all(
    ["demo-client", "demo-other-client", "demo-dlamini"].map(signIn),
  );
  const deadline = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const clientRequest = { creatorSlug: "thando", deadline, usageRights: "Personal portfolio" };
  const book = (authorization) => fetch(base + "/client/bookings", {
    method: "POST", headers: { authorization }, body: JSON.stringify(clientRequest),
  });
  assert.equal((await book(manager)).status, 403);
  const bookingResponse = await book(client);
  assert.equal(bookingResponse.status, 201);
  const booking = await bookingResponse.json();
  assert.equal(booking.businessId, null);
  assert.equal(booking.terms.feeCents, 50000);
  assert.equal(booking.terms.scope, "Five edited photos");
  assert.equal(booking.creatorId, "demo-thando");
  const bookingPath = base + `/bookings/${booking.id}`;
  const action = (path, authorization, body) => fetch(bookingPath + path, {
    method: "POST", headers: { authorization }, body: body === undefined ? undefined : JSON.stringify(body),
  });
  assert.equal((await fetch(bookingPath, { headers: { authorization: otherClient } })).status, 403);
  assert.equal((await fetch(bookingPath, { headers: { authorization: client } })).status, 200);
  assert.equal((await action("/accept", client)).status, 403);
  assert.equal((await action("/accept", owner)).status, 200);
  assert.equal((await action("/deliver", owner, { fileRef: "client/delivery-v1" })).status, 200);
  assert.equal((await action("/approve", otherClient)).status, 403);
  assert.equal((await action("/approve", manager)).status, 403);
  assert.equal((await action("/approve", client)).status, 200);
  assert.equal((await action("/campaign", client)).status, 403);
  assert.equal((await fetch(bookingPath + "/settlement", { headers: { authorization: otherClient } })).status, 403);
  const charge = await fetch(bookingPath + "/settlement", { headers: { authorization: client } });
  assert.deepEqual(await charge.json(), {
    status: "simulated", currency: "ZAR", agreedFeeCents: 50000, simulatedChargeCents: 55000,
  });
  assert.equal((await submit("DELETE", owner)).status, 204);
  assert.equal((await fetch(publicPath)).status, 404);
  assert.equal((await book(client)).status, 404);
  assert.equal((await fetch(new URL(imageUrl, base))).status, 404);
  const retained = await fetch(base + `/vault/assets/${asset.id}/download`, { headers: { authorization: owner } });
  assert.deepEqual(Buffer.from(await retained.arrayBuffer()), png);
});
