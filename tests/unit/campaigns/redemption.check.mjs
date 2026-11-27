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
    lane: "influencer", startsAt: 1000, endsAt: 500000, bonusCents: 2000, bonusCapCents: 4500,
  };
  service.registerCampaign(campaign);
  service.registerCampaign({ ...campaign, id: "weekday" });
  return service;
}

test("confirmed purchase is attributed once", () => {
  const service = setup();
  const { token } = service.issueToken("weekend", 1000);
  const purchase = { campaignId: "weekend", token, saleCents: 8000 };
  const { id, ...fields } = service.confirm(purchase, cashier, 2000);
  assert.ok(id);
  assert.deepEqual(fields, {
    campaignId: "weekend", bookingId: "booking", confirmedBy: "cashier",
    confirmedAt: 2000, saleCents: 8000, bonusCents: 2000,
    businessBonusChargeCents: 2200, creatorBonusEarningsCents: 1800, platformBonusFeeCents: 400,
  });
  assert.deepEqual(service.confirm(purchase, cashier, 600000), service.confirm(purchase, cashier, 2000));
  assert.throws(() => service.confirm({ ...purchase, saleCents: 9000 }, cashier, 3000), {
    code: "CONFLICT",
  });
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

test("production attribution has no bonus and shown tokens remain visible until confirmed", () => {
  const service = setup();
  service.registerCampaign({
    id: "production", bookingId: "booking-2", businessId: "bakery", lane: "production",
    startsAt: 1000, endsAt: 500000, bonusCents: 0, bonusCapCents: 0,
  });
  const { token } = service.issueToken("production", 1000);
  service.markShown("production", token, 2000);
  service.markShown("production", token, 2100);
  assert.equal(service.countUnconfirmedShown("production"), 1);
  const result = service.confirm({ campaignId: "production", token, saleCents: 8000 }, cashier, 3000);
  assert.equal(result.businessBonusChargeCents, 0);
  assert.equal(result.creatorBonusEarningsCents, 0);
  assert.equal(result.platformBonusFeeCents, 0);
  assert.equal(service.countUnconfirmedShown("production"), 0);
});
