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
  await call(path + "/accept", { token: creator });
  const file = { fileRef: "demo/car-wash-photos-v1" };
  await call(path + "/deliver", { token: creator, body: file, status: 409 });
  await call(path + "/approve-plan", { token: mentor });
  await call(path + "/review-work", { token: mentor, body: file });
  await call(path + "/deliver", { token: creator, body: file });
  await call(path + "/approve", { token: manager });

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
