import assert from "node:assert/strict";
import test from "node:test";
import { DemoRedemptions } from "../../../api/domains/campaigns/redemption.ts";

const cashier = {
  userId: "cashier",
  memberships: [{ businessId: "bakery", role: "cashier" }],
};

function setup() {
  const service = new DemoRedemptions();
  const campaign = {
    id: "weekend", bookingId: "booking", businessId: "bakery",
    startsAt: 1000, endsAt: 500000, bonusCents: 2000, bonusCapCents: 4500,
  };
  service.registerCampaign(campaign);
  service.registerCampaign({ ...campaign, id: "weekday" });
  return service;
}

test("confirmed purchase is attributed once", () => {
  const service = setup();
  const { token } = service.issueToken("weekend", 1000);
  const purchase = { campaignId: "weekend", token, saleCents: 8000 };
  assert.deepEqual(service.confirm(purchase, cashier, 2000), {
    campaignId: "weekend", bookingId: "booking", confirmedBy: "cashier",
    confirmedAt: 2000, saleCents: 8000, bonusCents: 2000,
  });
  assert.throws(() => service.confirm(purchase, cashier, 3000), { code: "USED" });
});

test("rejects the wrong business, role, campaign and purchase amount", () => {
  const service = setup();
  const { token } = service.issueToken("weekend", 1000);
  const purchase = { campaignId: "weekend", token, saleCents: 8000 };
  for (const membership of [
    { businessId: "another-shop", role: "cashier" },
    { businessId: "bakery", role: "manager" },
  ]) {
    assert.throws(() => service.confirm(purchase, {
      userId: "other", memberships: [membership],
    }, 2000), { code: "FORBIDDEN" });
  }
  assert.throws(() => service.confirm({ ...purchase, campaignId: "weekday" }, cashier, 2000), {
    code: "INVALID_TOKEN",
  });
  assert.throws(() => service.confirm({ ...purchase, saleCents: 12.5 }, cashier, 2000), {
    code: "VALIDATION",
  });
  assert.equal(service.confirm(purchase, cashier, 2000).bonusCents, 2000);
});

test("rejects expiry at the boundary and token issue outside the campaign window", () => {
  const service = setup();
  assert.throws(() => service.issueToken("weekend", 999), { code: "INACTIVE" });
  const { token, expiresAt } = service.issueToken("weekend", 499000);
  assert.equal(expiresAt, 500000);
  assert.throws(() => service.confirm({
    campaignId: "weekend", token, saleCents: 8000,
  }, cashier, expiresAt), { code: "EXPIRED" });
});

test("keeps attribution after the remaining budget cannot cover a full bonus", async () => {
  const service = setup();
  const results = await Promise.all(Array.from({ length: 3 }, async () => {
    const { token } = service.issueToken("weekend", 1000);
    return service.confirm({ campaignId: "weekend", token, saleCents: 8000 }, cashier, 2000);
  }));
  assert.deepEqual(results.map((result) => result.bonusCents), [2000, 2000, 0]);
  assert.equal(results.reduce((total, result) => total + result.saleCents, 0), 24000);
});
