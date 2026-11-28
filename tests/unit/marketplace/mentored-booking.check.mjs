import assert from "node:assert/strict";
import test from "node:test";
import {
  acceptBooking, approve, approveShootPlan, approveWorkForDelivery,
  deliver, requestBooking, requestChanges, viewTerms,
} from "../../../api/domains/marketplace/booking.ts";

const now = new Date("2026-11-28T09:00:00Z");
const manager = { userId: "dlamini", memberships: [{ businessId: "car-wash", role: "manager" }] };
const creator = { userId: "thando", memberships: [] };
const mentor = { userId: "naledi", memberships: [] };
const firstFile = { id: "first-version", fileRef: "photos-v1" };
const revisedFile = { id: "second-version", fileRef: "photos-v2" };

function request(mentorId) {
  return requestBooking({
    id: "booking",
    offer: { id: "offer", creatorId: creator.userId, feeCents: 50000, currency: "ZAR",
      scope: "Car wash photos", usageRights: "Business website" },
    brief: { id: "brief", businessId: "car-wash", status: "approved" },
    deadline: "2026-12-01",
    mentorId,
  }, manager, now);
}

test("the mentor reviews the plan and exact file before the creator can deliver", () => {
  const booking = acceptBooking(request(mentor.userId), creator, now);
  assert.equal(viewTerms(booking, manager).mentorId, mentor.userId);
  assert.throws(() => approveShootPlan(booking, creator, now), { code: "FORBIDDEN" });
  assert.throws(() => approveWorkForDelivery(booking, firstFile.fileRef, mentor, now), {
    code: "INVALID_TRANSITION",
  });
  const planned = approveShootPlan(booking, mentor, now);
  const reviewed = approveWorkForDelivery(planned, firstFile.fileRef, mentor, now);
  assert.throws(() => deliver(reviewed, revisedFile, creator, now), { code: "INVALID_TRANSITION" });
  const delivered = deliver(reviewed, firstFile, creator, now);
  assert.equal(delivered.deliverables[0].mentorApproval.by, mentor.userId);
  assert.throws(() => approve(delivered, mentor, now), { code: "FORBIDDEN" });
  assert.equal(approve(delivered, manager, now).status, "approved");
});

test("a requested revision needs fresh approval and keeps the earlier review", () => {
  const planned = approveShootPlan(acceptBooking(request(mentor.userId), creator, now), mentor, now);
  const firstReview = approveWorkForDelivery(planned, firstFile.fileRef, mentor, now);
  const delivered = deliver(firstReview, firstFile, creator, now);
  const revision = requestChanges(delivered, "Brighten the photo.", manager, now);
  assert.throws(() => deliver(revision, firstFile, creator, now), { code: "INVALID_TRANSITION" });
  const reviewed = approveWorkForDelivery(revision, revisedFile.fileRef, mentor, now);
  assert.equal(deliver(reviewed, revisedFile, creator, now).deliverables.length, 2);
  assert.equal(revision.deliverables[0].mentorApproval.by, mentor.userId);
});

test("bookings without a mentor still follow the existing delivery flow", () => {
  const accepted = acceptBooking(request(), creator, now);
  assert.equal(approve(deliver(accepted, firstFile, creator, now), manager, now).status, "approved");
});
