import assert from "node:assert/strict";
import { once } from "node:events";
import test from "node:test";
import { createDemoServer } from "../../api/routes/demo-server.mjs";

test("the mentored car-wash booking leads to one counted purchase", async (t) => {
  const server = createDemoServer();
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
  const booking = await call("/bookings", { token: manager, body: { deadline }, status: 201 });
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

  const secondOriginal = Buffer.from([0, 255, 13, 10]);
  const secondUpload = await upload(owner, secondOriginal);
  const otherUpload = await upload(otherCreator, Buffer.from("private to Naledi"));
  assert.equal(secondUpload.status, 201);
  assert.equal(otherUpload.status, 201);
  const secondMetadata = await secondUpload.json();
  const otherMetadata = await otherUpload.json();
  const exportUrl = base + "/vault/export";
  assert.equal((await fetch(exportUrl)).status, 401);
  assert.equal((await fetch(exportUrl, { headers: { authorization: cashier } })).status, 403);

  const exported = await fetch(exportUrl, { headers: { authorization: owner } });
  assert.equal(exported.status, 200);
  assert.equal(exported.headers.get("cache-control"), "no-store");
  assert.match(exported.headers.get("content-disposition"), /attachment.*rebook-vault\.json/);
  const archive = await exported.json();
  assert.equal(archive.format, "rebook-vault-archive");
  assert.equal(archive.version, 1);
  assert.deepEqual(archive.assets, [
    { ...metadata, encoding: "base64", content: raw.toString("base64") },
    { ...secondMetadata, encoding: "base64", content: secondOriginal.toString("base64") },
  ]);
  const otherExport = await fetch(exportUrl, { headers: { authorization: otherCreator } });
  assert.equal(otherExport.status, 200);
  assert.deepEqual((await otherExport.json()).assets.map(({ id }) => id), [otherMetadata.id]);
});
