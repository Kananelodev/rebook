import assert from "node:assert/strict";
import test from "node:test";
import {
  acceptBooking, approve, deliver, requestBooking, requestChanges, viewTerms,
} from "../../../api/domains/marketplace/booking.ts";

const now = new Date("2026-11-28T09:00:00Z");
const offer = { id: "svc", creatorId: "thando", feeCents: 50000, currency: "ZAR", scope: "Shoot", usageRights: "Web" };
const creator = { userId: "thando", roles: ["creator"], memberships: [] };
const client = { userId: "lerato", roles: ["client"], memberships: [] };
const otherClient = { userId: "sizwe", roles: ["client"], memberships: [] };
const manager = { userId: "dlamini", roles: ["manager"], memberships: [{ businessId: "car-wash", role: "manager" }] };

const request = (actor, extra = {}) => requestBooking({ id: "b", offer, deadline: "2026-12-10", ...extra }, actor, now);

test("an individual client can book without a business or a brief", () => {
  const booking = request(client, { requirements: "  Family portraits  " });
  assert.equal(booking.clientId, "lerato");
  assert.equal(booking.businessId, undefined);
  assert.equal(booking.briefId, undefined);
  assert.equal(booking.requirements, "Family portraits");
  assert.deepEqual(viewTerms(booking, client), viewTerms(booking, creator));
  assert.throws(() => viewTerms(booking, otherClient), { code: "FORBIDDEN" });
});

test("a business manager can book without a brief", () => {
  const booking = request(manager, { businessId: "car-wash" });
  assert.equal(booking.businessId, "car-wash");
  assert.equal(booking.clientId, undefined);
});

test("creators and people without a booking role cannot book", () => {
  assert.throws(() => request(creator), { code: "FORBIDDEN" });
  assert.throws(() => request({ userId: "x", roles: ["cashier"], memberships: [] }), { code: "FORBIDDEN" });
  assert.throws(() => request(manager, { businessId: "someone-else" }), { code: "FORBIDDEN" });
  assert.throws(() => request(client, { requirements: "x".repeat(2001) }), { code: "VALIDATION" });
});

test("accepting secures the simulated payment before work starts", () => {
  const requested = request(client);
  assert.equal(requested.payment, undefined);
  const accepted = acceptBooking(requested, creator, now);
  assert.deepEqual(accepted.payment, { status: "secured", simulated: true, at: now.toISOString() });
  assert.deepEqual(viewTerms(accepted, creator).payment, accepted.payment);
});

test("only the booking client approves or requests changes", () => {
  const delivered = deliver(acceptBooking(request(client), creator, now), { id: "d", fileRef: "f" }, creator, now);
  for (const outsider of [otherClient, manager, creator]) {
    assert.throws(() => approve(delivered, outsider, now), { code: "FORBIDDEN" });
    assert.throws(() => requestChanges(delivered, "redo", outsider, now), { code: "FORBIDDEN" });
  }
  assert.equal(requestChanges(delivered, "Brighter please", client, now).status, "changes_requested");
  assert.equal(approve(delivered, client, now).status, "approved");
});
