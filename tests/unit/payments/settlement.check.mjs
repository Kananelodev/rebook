import assert from "node:assert/strict";
import test from "node:test";
import { creatorEarnings, earningsCsv, simulatedSettlement } from "../../../api/domains/payments/settlement.mjs";

const booking = {
  id: "booking-1",
  creatorId: "creator-1",
  status: "approved",
  terms: { scope: '=Example "work"', currency: "ZAR", feeCents: 50000 },
  history: [{ to: "approved", at: "2026-11-28T08:00:00.000Z" }],
};

test("base settlement reconciles with and without a mentor", () => {
  for (const [mentorship, mentorShareCents, creatorNetCents] of [
    [undefined, 0, 45000],
    [{ mentorId: "mentor" }, 9000, 36000],
  ]) {
    const result = simulatedSettlement({ ...booking, mentorship });
    assert.equal(result.status, "simulated");
    assert.equal(result.agreedFeeCents, 50000);
    assert.equal(result.creatorFeeCents, 5000);
    assert.equal(result.mentorShareCents, mentorShareCents);
    assert.equal(result.creatorNetCents, creatorNetCents);
    assert.equal(result.businessChargeCents, 55000);
    assert.equal(result.creatorNetCents + result.mentorShareCents + result.platformFeeCents, result.businessChargeCents);
  }
  assert.equal(simulatedSettlement({ ...booking, status: "delivered" }), undefined);
});

test("earnings and CSV include only the creator's approved jobs and total each currency independently", () => {
  const summary = creatorEarnings([
    booking,
    { ...booking, id: "booking-2", terms: { ...booking.terms, currency: "USD", feeCents: 1000 } },
    { ...booking, id: "pending", status: "delivered" },
    { ...booking, id: "other", creatorId: "creator-2" },
  ], "creator-1");
  assert.deepEqual(summary.jobs.map(({ bookingId }) => bookingId), ["booking-1", "booking-2"]);
  assert.deepEqual(summary.totals.map(({ currency, creatorNetCents }) => [currency, creatorNetCents]),
    [["ZAR", 45000], ["USD", 900]]);
  const csv = earningsCsv(summary);
  assert.match(csv, /"'=Example ""work"""/);
  assert.match(csv, /"total","simulated","","","","ZAR",50000,5000,0,45000,1/);
  assert.doesNotMatch(csv, /pending|other/);
});
