import assert from "node:assert/strict";
import test from "node:test";
import { createAcademy } from "../../../api/domains/academy/academy.ts";
import { createHub } from "../../../api/domains/creators/hub.ts";
import { png, testWorld } from "../../helpers/fixtures.mjs";

const course = {
  title: "Product photos with your phone", category: "photography", level: "beginner",
  summary: "Shoot clean product photos with a phone and a window.",
  taskTitle: "Shoot three products", taskBrief: "Photograph three products on a plain background.",
  rubric: ["Even light", "Sharp focus"],
  lessons: [
    { title: "Find your light", body: "Stand side-on to a window." },
    { title: "Clean backgrounds", body: "Use a white sheet.", mediaUrl: "https://example.com/video" },
  ],
};

/** Thando teaches (verified + a completed job); Naledi is verified with no jobs; Lerato is a client. */
function setup() {
  const world = testWorld();
  const verified = new Set(["thando", "naledi"]);
  const trust = { isIdVerified: (id) => verified.has(id), isBusinessVerified: () => true };
  world.db.prepare(`INSERT INTO bookings (id, creator_id, client_id, status, doc, created_at, updated_at)
    VALUES ('b1', 'thando', 'lerato', 'approved', '{}', ?, ?)`).run(new Date().toISOString(), new Date().toISOString());
  const academy = createAcademy(world.db, world.vault, trust);
  const admin = { userId: "admin", roles: ["admin"], memberships: [] };
  world.db.prepare("INSERT INTO users (id, display_name, roles, is_demo, created_at) VALUES ('admin', 'Admin', '[\"admin\"]', 1, ?)")
    .run(new Date().toISOString());
  return { ...world, academy, admin, verified, trust };
}

function published(ctx) {
  const draft = ctx.academy.createCourse(ctx.actor("thando"), course);
  ctx.academy.submitForReview(ctx.actor("thando"), draft.id, true);
  return ctx.academy.decide(ctx.admin, draft.id, { decision: "approved" });
}

test("teaching needs a verified ID and a completed job, or an admin grant", () => {
  const ctx = setup();
  assert.equal(ctx.academy.canTeach(ctx.actor("thando")), true);
  assert.equal(ctx.academy.canTeach(ctx.actor("naledi")), false, "verified but no completed job");
  assert.throws(() => ctx.academy.createCourse(ctx.actor("naledi"), course), { code: "FORBIDDEN" });
  ctx.db.prepare("INSERT INTO creator_profiles (user_id, handle, display_name, discipline, location, bio, links, updated_at) VALUES ('naledi', 'naledi', 'Naledi', '', '', '', '[]', ?)")
    .run(new Date().toISOString());
  assert.throws(() => ctx.academy.grantInstructor(ctx.actor("thando"), "naledi"), { code: "FORBIDDEN" });
  ctx.academy.grantInstructor(ctx.admin, "naledi");
  assert.equal(ctx.academy.canTeach(ctx.actor("naledi")), true);
});

test("a course is reviewed by an admin before it is public, with a rights declaration", () => {
  const ctx = setup();
  const thando = ctx.actor("thando");
  assert.throws(() => ctx.academy.createCourse(thando, { ...course, category: "x" }), { code: "VALIDATION" });
  assert.throws(() => ctx.academy.createCourse(thando, { ...course, lessons: [{ title: "x", body: "y", mediaUrl: "javascript:alert(1)" }] }), { code: "VALIDATION" });
  const draft = ctx.academy.createCourse(thando, { ...course, rubric: [] });
  assert.equal(draft.status, "draft");
  assert.deepEqual(ctx.academy.catalogue(), []);
  assert.throws(() => ctx.academy.view(ctx.actor("lerato"), draft.id), { code: "NOT_FOUND" });
  assert.throws(() => ctx.academy.submitForReview(thando, draft.id, false), { code: "VALIDATION" });
  assert.throws(() => ctx.academy.submitForReview(thando, draft.id, true), { code: "VALIDATION" }, "needs a rubric");
  ctx.academy.updateCourse(thando, draft.id, course);
  assert.equal(ctx.academy.submitForReview(thando, draft.id, true).status, "in_review");
  assert.throws(() => ctx.academy.updateCourse(thando, draft.id, course), { code: "INVALID_TRANSITION" });
  assert.throws(() => ctx.academy.decide(thando, draft.id, { decision: "approved" }), { code: "FORBIDDEN" });
  assert.throws(() => ctx.academy.decide(ctx.admin, draft.id, { decision: "rejected" }), { code: "VALIDATION" }, "rejection needs a reason");
  const rejected = ctx.academy.decide(ctx.admin, draft.id, { decision: "rejected", note: "Lesson 2 uses a copyrighted video." });
  assert.equal(rejected.reviewNote, "Lesson 2 uses a copyrighted video.");
  ctx.academy.submitForReview(thando, draft.id, true);
  assert.equal(ctx.academy.decide(ctx.admin, draft.id, { decision: "approved" }).status, "published");
  assert.equal(ctx.academy.catalogue({ category: "photography" }).length, 1);
  assert.equal(ctx.academy.catalogue({ category: "audio" }).length, 0);
});

test("learners see the outline before enrolling, then the lessons; progress survives course edits", () => {
  const ctx = setup();
  const live = published(ctx);
  const lerato = ctx.actor("lerato");
  const outline = ctx.academy.view(lerato, live.id);
  assert.equal(outline.enrolled, false);
  assert.ok(outline.lessons.every((lesson) => lesson.body === ""));
  assert.throws(() => ctx.academy.completeLesson(lerato, live.id, outline.lessons[0].id), { code: "FORBIDDEN" });
  assert.throws(() => ctx.academy.enrol(ctx.actor("thando"), live.id), { code: "VALIDATION" });
  const enrolled = ctx.academy.enrol(lerato, live.id);
  assert.equal(enrolled.lessons[0].body, "Stand side-on to a window.");
  assert.equal(ctx.academy.completeLesson(lerato, live.id, enrolled.lessons[0].id).completed, 1);

  // The instructor withdraws, edits (keeping lesson ids) and republishes.
  const thando = ctx.actor("thando");
  ctx.academy.withdraw(thando, live.id);
  const lessons = ctx.academy.teachView(thando, live.id).lessons;
  ctx.academy.updateCourse(thando, live.id, { ...course, lessons: [{ ...lessons[0], title: "Find good light" }, lessons[1], { title: "Edit", body: "Crop square." }] });
  ctx.academy.submitForReview(thando, live.id, true);
  ctx.academy.decide(ctx.admin, live.id, { decision: "approved" });
  const progress = ctx.academy.view(lerato, live.id).progress;
  assert.equal(progress.completed, 1);
  assert.equal(progress.total, 3);
});

test("the practical task goes to the learner's Vault; the instructor passes it and the badge shows on the Hub", async () => {
  const ctx = setup();
  const live = published(ctx);
  const naledi = ctx.actor("naledi"); // a creator account, so it has a Vault
  const { lessons } = ctx.academy.enrol(naledi, live.id);
  assert.throws(() => ctx.academy.submitTask(naledi, live.id, "shots.png", png(1), ""), { code: "INVALID_TRANSITION" });
  for (const lesson of lessons) ctx.academy.completeLesson(naledi, live.id, lesson.id);
  const lerato = ctx.actor("lerato");
  ctx.academy.enrol(lerato, live.id);
  for (const lesson of lessons) ctx.academy.completeLesson(lerato, live.id, lesson.id);
  assert.throws(() => ctx.academy.submitTask(lerato, live.id, "shots.png", png(1), ""), { code: "FORBIDDEN" }, "client accounts have no Vault");

  const first = ctx.academy.submitTask(naledi, live.id, "shots.png", png(1), "Window light");
  assert.equal(first.status, "submitted");
  const asset = ctx.vault.listForOwner(naledi).find((entry) => entry.id === first.vaultAssetId);
  assert.equal(asset.project, "Academy: Product photos with your phone");
  assert.throws(() => ctx.academy.submitTask(naledi, live.id, "again.png", png(2), ""), { code: "CONFLICT" });
  assert.throws(() => ctx.academy.submissionFile(lerato, first.id), { code: "NOT_FOUND" });
  assert.ok(ctx.academy.submissionFile(ctx.actor("thando"), first.id).content.length > 0);

  const thando = ctx.actor("thando");
  assert.throws(() => ctx.academy.review(naledi, first.id, { decision: "passed" }), { code: "NOT_FOUND" });
  assert.throws(() => ctx.academy.review(thando, first.id, { decision: "needs_work" }), { code: "VALIDATION" }, "needs feedback");
  ctx.academy.review(thando, first.id, { decision: "needs_work", feedback: "The second shot is soft. Use a timer." });
  assert.deepEqual(ctx.academy.badges("naledi"), []);
  const second = ctx.academy.submitTask(naledi, live.id, "shots-v2.png", png(2), "Sharper now");
  assert.equal(second.id, first.id);
  assert.equal(second.status, "submitted");
  ctx.academy.review(thando, second.id, { decision: "passed", feedback: "Lovely, even light." });
  assert.throws(() => ctx.academy.review(thando, second.id, { decision: "passed" }), { code: "INVALID_TRANSITION" });

  const badges = ctx.academy.badges("naledi");
  assert.deepEqual(badges.map((badge) => badge.title), ["Product photos with your phone"]);
  assert.equal(ctx.academy.mine(naledi).badges.length, 1);

  const hub = createHub(ctx.db, ctx.store, ctx.vault, ctx.trust);
  hub.saveProfile(naledi, { handle: "naledi", displayName: "Naledi", discipline: "Audio", bio: "", links: [] });
  hub.setProfilePublished(naledi, true);
  assert.equal(hub.publicProfile("naledi").badges[0].instructorName, "thando");
  assert.equal(hub.listPublic({ academy: "1" })[0].academyBadges, 1);

  // A badge only counts while the course is published.
  ctx.academy.withdraw(thando, live.id);
  assert.deepEqual(hub.listPublic({ academy: "1" }), []);
});

test("outside demo mode, courses by fictional sample instructors are hidden, except for learners already enrolled", () => {
  const ctx = setup();
  const sample = published(ctx);
  ctx.academy.enrol(ctx.actor("lerato"), sample.id);
  ctx.db.prepare("UPDATE users SET is_demo = 0 WHERE id IN ('naledi', 'lerato')").run();
  const live = createAcademy(ctx.db, ctx.vault, ctx.trust, { hideSamples: true });
  assert.deepEqual(live.catalogue(), []);
  assert.throws(() => live.view(ctx.actor("naledi"), sample.id), { code: "NOT_FOUND" });
  assert.throws(() => live.view(undefined, sample.id), { code: "NOT_FOUND" });
  assert.throws(() => live.enrol(ctx.actor("naledi"), sample.id), { code: "NOT_FOUND" });
  assert.equal(live.view(ctx.actor("lerato"), sample.id).enrolled, true, "an enrolled learner keeps access");
  assert.equal(ctx.academy.catalogue().length, 1, "demo mode still lists it");
});
