import assert from "node:assert/strict";
import test from "node:test";
import { createBookingStore } from "../../../api/domains/marketplace/store.ts";
import { createJobs } from "../../../api/domains/marketplace/jobs.ts";
import { createReviews } from "../../../api/domains/marketplace/reviews.ts";
import { acceptBooking, approve, deliver } from "../../../api/domains/marketplace/booking.ts";
import { createHub } from "../../../api/domains/creators/hub.ts";
import { testWorld } from "../../helpers/fixtures.mjs";

const future = new Date(Date.now() + 14 * 864e5).toISOString().slice(0, 10);
const jobInput = {
  title: "Car wash launch photos", category: "photography", description: "Before/after shots of our new bay.",
  budgetCents: 150000, deadline: future, location: "Soweto", province: "Gauteng",
  deliverables: "12 edited photos", usageRights: "Social and print, 12 months",
};

function setup({ businessVerified = true, verifiedCreators = ["thando", "naledi"] } = {}) {
  const world = testWorld();
  const trust = {
    isIdVerified: (id) => verifiedCreators.includes(id),
    isBusinessVerified: () => businessVerified,
  };
  const bookings = createBookingStore(world.db);
  const jobs = createJobs(world.db, bookings, trust);
  const reviews = createReviews(world.db);
  return { ...world, trust, bookings, jobs, reviews };
}

test("only a verified business can post a job, with a known category and a future deadline", () => {
  const unverified = setup({ businessVerified: false });
  assert.throws(() => unverified.jobs.post(unverified.actor("dlamini"), jobInput), { code: "FORBIDDEN" });

  const { jobs, actor } = setup();
  assert.throws(() => jobs.post(actor("thando"), jobInput), { code: "FORBIDDEN" });
  assert.throws(() => jobs.post(actor("dlamini"), { ...jobInput, category: "juggling" }), { code: "VALIDATION" });
  assert.throws(() => jobs.post(actor("dlamini"), { ...jobInput, deadline: "2020-01-01" }), { code: "VALIDATION" });
  const job = jobs.post(actor("dlamini"), jobInput);
  assert.equal(job.status, "open");
  assert.equal(job.businessName, "car-wash");
  assert.deepEqual(jobs.listOpen({ category: "photography" }).map((entry) => entry.id), [job.id]);
  assert.deepEqual(jobs.listOpen({ category: "audio" }), []);
  assert.deepEqual(jobs.listOpen({ province: "Western Cape" }), []);
});

test("only ID-verified creators can apply, once each, and the business sees every applicant", () => {
  const { jobs, actor } = setup({ verifiedCreators: ["thando"] });
  const job = jobs.post(actor("dlamini"), jobInput);
  assert.throws(() => jobs.apply(actor("naledi"), job.id, { note: "Hi", quoteCents: 100000 }), { code: "FORBIDDEN" });
  assert.throws(() => jobs.apply(actor("lerato"), job.id, { note: "Hi", quoteCents: 100000 }), { code: "FORBIDDEN" });
  const application = jobs.apply(actor("thando"), job.id, { note: "I shoot cars weekly.", quoteCents: 140000, portfolio: ["not-mine"] });
  assert.deepEqual(application.portfolio, [], "only the creator's own published work can be attached");
  assert.throws(() => jobs.apply(actor("thando"), job.id, { note: "Again", quoteCents: 1 }), { code: "CONFLICT" });

  const business = jobs.view(actor("dlamini"), job.id);
  assert.equal(business.viewerRole, "business");
  assert.equal(business.applications.length, 1);
  const creator = jobs.view(actor("thando"), job.id);
  assert.deepEqual(creator.applications, [], "creators never see other applicants");
  assert.equal(creator.myApplication.id, application.id);
});

test("hiring turns the quote into a protected booking and declines the other applicants", () => {
  const { jobs, actor, bookings } = setup();
  const job = jobs.post(actor("dlamini"), jobInput);
  const thando = jobs.apply(actor("thando"), job.id, { note: "Me", quoteCents: 140000 });
  const naledi = jobs.apply(actor("naledi"), job.id, { note: "Me too", quoteCents: 120000 });
  assert.throws(() => jobs.hire(actor("thando"), thando.id), { code: "FORBIDDEN" });
  jobs.shortlist(actor("dlamini"), thando.id);

  const booking = jobs.hire(actor("dlamini"), thando.id);
  assert.equal(booking.status, "requested");
  assert.equal(booking.creatorId, "thando");
  assert.equal(booking.businessId, "car-wash");
  assert.equal(booking.terms.feeCents, 140000);
  assert.equal(booking.terms.deadline, future);
  assert.ok(bookings.get(booking.id));

  const after = jobs.view(actor("dlamini"), job.id);
  assert.equal(after.job.status, "hired");
  assert.equal(after.job.bookingId, booking.id);
  assert.deepEqual(Object.fromEntries(after.applications.map((entry) => [entry.id, entry.status])),
    { [thando.id]: "hired", [naledi.id]: "declined" });
  assert.throws(() => jobs.hire(actor("dlamini"), naledi.id), { code: "INVALID_TRANSITION" });
  assert.deepEqual(jobs.listOpen(), [], "filled jobs leave the open list");
});

test("a withdrawn application can be resubmitted; closing a job declines what's left", () => {
  const { jobs, actor } = setup();
  const job = jobs.post(actor("dlamini"), jobInput);
  const first = jobs.apply(actor("thando"), job.id, { note: "Me", quoteCents: 140000 });
  assert.equal(jobs.withdraw(actor("thando"), first.id).status, "withdrawn");
  assert.throws(() => jobs.withdraw(actor("naledi"), first.id), { code: "NOT_FOUND" });
  assert.equal(jobs.apply(actor("thando"), job.id, { note: "Back", quoteCents: 130000 }).status, "submitted");
  assert.equal(jobs.close(actor("dlamini"), job.id).status, "closed");
  assert.equal(jobs.myApplications(actor("thando"))[0].status, "declined");
  assert.throws(() => jobs.apply(actor("naledi"), job.id, { note: "Late", quoteCents: 1 }), { code: "INVALID_TRANSITION" });
});

test("reviews: the requester rates once after approval; the creator replies once", () => {
  const { jobs, reviews, actor } = setup();
  const job = jobs.post(actor("dlamini"), jobInput);
  const application = jobs.apply(actor("thando"), job.id, { note: "Me", quoteCents: 140000 });
  let booking = jobs.hire(actor("dlamini"), application.id);
  assert.throws(() => reviews.leave(actor("dlamini"), booking, { rating: 5 }), { code: "INVALID_TRANSITION" });

  booking = acceptBooking(booking, actor("thando"));
  booking = deliver(booking, { id: "d1", fileRef: "f1" }, actor("thando"));
  booking = approve(booking, actor("dlamini"));
  assert.throws(() => reviews.leave(actor("thando"), booking, { rating: 5 }), { code: "FORBIDDEN" });
  assert.throws(() => reviews.leave(actor("dlamini"), booking, { rating: 6 }), { code: "VALIDATION" });
  assert.throws(() => reviews.leave(actor("dlamini"), booking, { rating: 4.5 }), { code: "VALIDATION" });
  const review = reviews.leave(actor("dlamini"), booking, { rating: 5, comment: "Sharp, on time." });
  assert.equal(review.rating, 5);
  assert.throws(() => reviews.leave(actor("dlamini"), booking, { rating: 1 }), { code: "CONFLICT" });

  assert.throws(() => reviews.reply(actor("dlamini"), booking, "x"), { code: "FORBIDDEN" });
  assert.throws(() => reviews.reply(actor("thando"), booking, "  "), { code: "VALIDATION" });
  assert.equal(reviews.reply(actor("thando"), booking, "Thank you!").reply, "Thank you!");
  assert.throws(() => reviews.reply(actor("thando"), booking, "Again"), { code: "CONFLICT" });

  const summary = reviews.summary("thando");
  assert.equal(summary.count, 1);
  assert.equal(summary.average, 5);
  assert.equal(summary.recent[0].reviewerName, "car-wash");
});

test("the directory filters by category, province, verification and price, and puts trusted creators first", () => {
  const verified = ["naledi", "thando"];
  const world = setup({ verifiedCreators: verified });
  const hub = createHub(world.db, world.store, world.vault, world.trust);
  const thando = world.actor("thando");
  const naledi = world.actor("naledi");
  hub.saveProfile(thando, { handle: "thando", displayName: "Thando", discipline: "Photographer", bio: "", links: [],
    category: "photography", province: "Gauteng" });
  hub.saveProfile(naledi, { handle: "naledi", displayName: "Naledi", discipline: "Audio", bio: "", links: [],
    category: "audio", province: "Western Cape" });
  assert.throws(() => hub.saveProfile(thando, { handle: "thando", displayName: "T", discipline: "P", bio: "", links: [],
    province: "Atlantis" }), { code: "VALIDATION" });
  hub.addService(thando, { title: "Shoot", priceCents: 80000, deliverables: "x", usageRights: "y", category: "photography", published: true });
  hub.addService(naledi, { title: "Mix", priceCents: 200000, deliverables: "x", usageRights: "y", category: "videography", published: true });
  hub.setProfilePublished(thando, true);
  hub.setProfilePublished(naledi, true);
  verified.pop(); // Thando's verification lapses; the directory reflects it live.

  const handles = (filters) => hub.listPublic(filters).map((card) => card.handle);
  assert.deepEqual(handles({}), ["naledi", "thando"], "verified first by default");
  assert.deepEqual(handles({ category: "videography" }), ["naledi"], "a service category counts too");
  assert.deepEqual(handles({ province: "Gauteng" }), ["thando"]);
  assert.deepEqual(handles({ verified: "1" }), ["naledi"]);
  assert.deepEqual(handles({ maxPriceCents: "100000" }), ["thando"]);
  assert.deepEqual(handles({ sort: "price" }), ["thando", "naledi"]);
  assert.deepEqual(handles("thand"), ["thando"], "a plain search string still works");
  const card = hub.listPublic({ q: "naledi" })[0];
  assert.deepEqual(card.categories.sort(), ["audio", "videography"]);
  assert.equal(card.rating, null);
  assert.equal(hub.publicProfile("thando").reviews.count, 0);
  assert.equal(hub.publicProfile("thando").province, "Gauteng");
});

test("outside demo mode, jobs posted by fictional sample businesses are hidden and can't be applied for", () => {
  const { db, bookings, trust, jobs, actor } = setup();
  const sample = jobs.post(actor("dlamini"), jobInput);
  db.prepare("UPDATE users SET is_demo = 0 WHERE id = 'naledi'").run();
  const live = createJobs(db, bookings, trust, { hideSamples: true });
  assert.deepEqual(live.listOpen(), []);
  assert.throws(() => live.view(actor("naledi"), sample.id), { code: "NOT_FOUND" });
  assert.throws(() => live.apply(actor("naledi"), sample.id, { note: "Hi", quoteCents: 100000 }), { code: "NOT_FOUND" });
  assert.deepEqual(jobs.listOpen().map((job) => job.id), [sample.id], "demo mode still lists it");
});
