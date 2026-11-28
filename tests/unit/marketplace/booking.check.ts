import assert from "node:assert/strict";
import { describe, it } from "node:test";

// Minimal expect() over node:assert, so the original assertions read unchanged.
const expect = (actual: any) => ({
  toBe: (expected: unknown) => assert.strictEqual(actual, expected),
  toEqual: (expected: unknown) => assert.deepStrictEqual(actual, expected),
  toHaveLength: (length: number) => assert.equal(actual.length, length),
  toThrow: (error: any) => assert.throws(actual, error),
});
import {
  type Actor,
  type Booking,
  type BriefRef,
  type OfferRef,
  BookingError,
  acceptBooking,
  approve,
  canTransition,
  deliver,
  requestBooking,
  requestChanges,
  updateTerms,
  viewTerms,
} from "../../../api/domains/marketplace/booking.ts";

// Fictional demo actors (see db/seeds — never real personal data).
const NOW = new Date("2026-12-01T09:00:00Z");
const BIZ = "biz-kasi-coffee";
const OTHER_BIZ = "biz-other";

const manager: Actor = { userId: "u-thandi", memberships: [{ businessId: BIZ, role: "manager" }] };
const otherManager: Actor = { userId: "u-sipho", memberships: [{ businessId: OTHER_BIZ, role: "manager" }] };
const cashier: Actor = { userId: "u-lerato", memberships: [{ businessId: BIZ, role: "cashier" }] };
const creator: Actor = { userId: "u-ayanda", memberships: [] };
const otherCreator: Actor = { userId: "u-neo", memberships: [] };

const offer: OfferRef = {
  id: "offer-1",
  creatorId: creator.userId,
  feeCents: 150_000,
  currency: "ZAR",
  scope: "10 edited product photos",
  usageRights: "Social media and in-store, 12 months",
};
const brief: BriefRef = { id: "brief-1", businessId: BIZ, status: "approved" };

function code(fn: () => unknown): string | undefined {
  try {
    fn();
  } catch (e) {
    if (e instanceof BookingError) return e.code;
    throw e;
  }
  return undefined;
}

function requested(): Booking {
  return requestBooking({ id: "bk-1", offer, brief, deadline: "2026-12-15" }, manager, NOW);
}
const accepted = () => acceptBooking(requested(), creator, NOW);
const delivered = () => deliver(accepted(), { id: "dl-1", fileRef: "uploads/photos.zip" }, creator, NOW);

describe("requesting a booking", () => {
  it("creates a requested booking with terms taken from the offer", () => {
    const b = requested();
    expect(b.status).toBe("requested");
    expect(b.businessId).toBe(BIZ);
    expect(b.creatorId).toBe(creator.userId);
    expect(b.terms).toEqual({
      feeCents: 150_000,
      currency: "ZAR",
      scope: offer.scope,
      usageRights: offer.usageRights,
      deadline: "2026-12-15",
    });
    expect(b.history).toHaveLength(1);
  });

  it("requires a manager of the brief's business", () => {
    const input = { id: "bk", offer, brief, deadline: "2026-12-15" };
    expect(code(() => requestBooking(input, otherManager, NOW))).toBe("FORBIDDEN");
    expect(code(() => requestBooking(input, cashier, NOW))).toBe("FORBIDDEN");
    expect(code(() => requestBooking(input, creator, NOW))).toBe("FORBIDDEN");
  });

  it("requires an approved brief", () => {
    const draft: BriefRef = { ...brief, status: "draft" };
    expect(code(() => requestBooking({ id: "bk", offer, brief: draft, deadline: "2026-12-15" }, manager, NOW))).toBe(
      "VALIDATION",
    );
  });

  it("rejects invalid terms", () => {
    const base = { id: "bk", brief, deadline: "2026-12-15" };
    expect(code(() => requestBooking({ ...base, offer: { ...offer, feeCents: 0 } }, manager, NOW))).toBe("VALIDATION");
    expect(code(() => requestBooking({ ...base, offer: { ...offer, feeCents: 10.5 } }, manager, NOW))).toBe("VALIDATION");
    expect(code(() => requestBooking({ ...base, offer: { ...offer, scope: " " } }, manager, NOW))).toBe("VALIDATION");
    expect(code(() => requestBooking({ ...base, offer: { ...offer, usageRights: "" } }, manager, NOW))).toBe("VALIDATION");
    expect(code(() => requestBooking({ ...base, offer, deadline: "15/12/2026" }, manager, NOW))).toBe("VALIDATION");
    expect(code(() => requestBooking({ ...base, offer, deadline: "2026-11-30" }, manager, NOW))).toBe("VALIDATION");
  });
});

describe("terms are identical for both parties and locked after acceptance", () => {
  it("creator and manager see the same terms", () => {
    const b = requested();
    expect(viewTerms(b, creator)).toEqual(viewTerms(b, manager));
  });

  it("outsiders cannot view terms", () => {
    expect(code(() => viewTerms(requested(), otherManager))).toBe("FORBIDDEN");
    expect(code(() => viewTerms(requested(), otherCreator))).toBe("FORBIDDEN");
  });

  it("terms can be edited while requested", () => {
    const b = updateTerms(requested(), { feeCents: 175_000 }, creator, NOW);
    expect(b.terms.feeCents).toBe(175_000);
    expect(viewTerms(b, manager).terms.feeCents).toBe(175_000);
    expect(viewTerms(b, manager).locked).toBe(false);
  });

  it("terms are locked after acceptance", () => {
    const b = accepted();
    expect(viewTerms(b, creator).locked).toBe(true);
    expect(code(() => updateTerms(b, { feeCents: 1 }, manager, NOW))).toBe("TERMS_LOCKED");
    expect(code(() => updateTerms(b, { deadline: "2027-01-01" }, creator, NOW))).toBe("TERMS_LOCKED");
  });

  it("terms object cannot be mutated in place", () => {
    const b = requested();
    expect(() => {
      (b.terms as { feeCents: number }).feeCents = 1;
    }).toThrow(TypeError);
  });
});

describe("only the creator can accept and deliver", () => {
  it("other users cannot accept", () => {
    expect(code(() => acceptBooking(requested(), manager, NOW))).toBe("FORBIDDEN");
    expect(code(() => acceptBooking(requested(), otherCreator, NOW))).toBe("FORBIDDEN");
  });

  it("other users cannot deliver", () => {
    const input = { id: "dl", fileRef: "x.zip" };
    expect(code(() => deliver(accepted(), input, manager, NOW))).toBe("FORBIDDEN");
    expect(code(() => deliver(accepted(), input, otherCreator, NOW))).toBe("FORBIDDEN");
  });

  it("delivery needs a file", () => {
    expect(code(() => deliver(accepted(), { id: "dl", fileRef: "" }, creator, NOW))).toBe("VALIDATION");
  });

  it("delivery records the deliverable", () => {
    const b = delivered();
    expect(b.status).toBe("delivered");
    expect(b.deliverables).toEqual([
      { id: "dl-1", fileRef: "uploads/photos.zip", submittedAt: NOW.toISOString() },
    ]);
  });
});

describe("only the booking business's manager can approve", () => {
  it("approves a delivered booking", () => {
    const b = approve(delivered(), manager, NOW);
    expect(b.status).toBe("approved");
    expect(b.history.map((h) => h.to)).toEqual(["requested", "accepted", "delivered", "approved"]);
  });

  it("rejects the creator, a cashier and another business's manager", () => {
    expect(code(() => approve(delivered(), creator, NOW))).toBe("FORBIDDEN");
    expect(code(() => approve(delivered(), cashier, NOW))).toBe("FORBIDDEN");
    expect(code(() => approve(delivered(), otherManager, NOW))).toBe("FORBIDDEN");
  });
});

describe("changes requested loop", () => {
  it("manager requests changes with a note, creator redelivers, manager approves", () => {
    let b = requestChanges(delivered(), "Brighter lighting please", manager, NOW);
    expect(b.status).toBe("changes_requested");
    expect(b.history.at(-1)?.note).toBe("Brighter lighting please");

    b = deliver(b, { id: "dl-2", fileRef: "uploads/photos-v2.zip" }, creator, NOW);
    expect(b.status).toBe("delivered");
    expect(b.deliverables).toHaveLength(2);

    b = approve(b, manager, NOW);
    expect(b.status).toBe("approved");
  });

  it("requires a note and the right manager", () => {
    expect(code(() => requestChanges(delivered(), "  ", manager, NOW))).toBe("VALIDATION");
    expect(code(() => requestChanges(delivered(), "redo", otherManager, NOW))).toBe("FORBIDDEN");
    expect(code(() => requestChanges(delivered(), "redo", creator, NOW))).toBe("FORBIDDEN");
  });
});

describe("invalid transitions are rejected", () => {
  it("cannot approve before delivery", () => {
    expect(code(() => approve(requested(), manager, NOW))).toBe("INVALID_TRANSITION");
    expect(code(() => approve(accepted(), manager, NOW))).toBe("INVALID_TRANSITION");
  });

  it("cannot deliver before acceptance", () => {
    expect(code(() => deliver(requested(), { id: "dl", fileRef: "x" }, creator, NOW))).toBe("INVALID_TRANSITION");
  });

  it("cannot accept twice", () => {
    expect(code(() => acceptBooking(accepted(), creator, NOW))).toBe("INVALID_TRANSITION");
  });

  it("cannot request changes before delivery", () => {
    expect(code(() => requestChanges(accepted(), "redo", manager, NOW))).toBe("INVALID_TRANSITION");
  });

  it("approved is final", () => {
    const b = approve(delivered(), manager, NOW);
    expect(code(() => approve(b, manager, NOW))).toBe("INVALID_TRANSITION");
    expect(code(() => requestChanges(b, "redo", manager, NOW))).toBe("INVALID_TRANSITION");
    expect(code(() => deliver(b, { id: "dl", fileRef: "x" }, creator, NOW))).toBe("INVALID_TRANSITION");
  });

  it("transition table matches the design", () => {
    expect(canTransition("requested", "accepted")).toBe(true);
    expect(canTransition("accepted", "delivered")).toBe(true);
    expect(canTransition("delivered", "approved")).toBe(true);
    expect(canTransition("delivered", "changes_requested")).toBe(true);
    expect(canTransition("changes_requested", "delivered")).toBe(true);
    expect(canTransition("requested", "approved")).toBe(false);
    expect(canTransition("changes_requested", "approved")).toBe(false);
  });
});

describe("commands do not mutate their input", () => {
  it("returns new booking objects", () => {
    const before = requested();
    const snapshot = JSON.stringify(before);
    acceptBooking(before, creator, NOW);
    expect(JSON.stringify(before)).toBe(snapshot);
  });
});
