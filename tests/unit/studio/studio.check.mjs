import assert from "node:assert/strict";
import test from "node:test";
import { createFakeAi, disabledAi } from "../../../api/adapters/ai/gemini.ts";
import { createStudio, planTemplate, templateNotice, validatePlanInput } from "../../../api/domains/studio/studio.ts";
import { testWorld } from "../../helpers/fixtures.mjs";

const planInput = {
  project: "Podcast episode", goal: "Grow listeners", budget: "R500",
  equipment: "smartphone and two mics", platforms: ["TikTok", "YouTube"],
};
const briefInput = { product: "Weekend car wash special", goal: "More Saturday customers" };

const aiPlan = {
  title: "AI plan", summary: "Summary", outline: ["a", "b"], checklist: ["c"],
  schedule: [{ when: "Day 1", task: "Shoot" }], clipIdeas: ["x", "y", "z"],
  captions: [{ platform: "TikTok", text: "Caption" }],
  priceCents: 999999, // anything outside the schema is dropped
};

test("AI output is validated, labelled and stripped to the schema", async () => {
  const world = testWorld();
  const studio = createStudio(world.db, createFakeAi(aiPlan));
  const draft = await studio.createDraft(world.actor("thando"), "production_plan", planInput);
  assert.equal(draft.source, "ai");
  assert.equal(draft.status, "draft");
  assert.equal(draft.content.title, "AI plan");
  assert.equal("priceCents" in draft.content, false);
});

for (const [label, ai] of [
  ["AI disabled", disabledAi],
  ["AI error", createFakeAi(new Error("quota exceeded"))],
  ["invalid AI shape", createFakeAi({ title: "Only a title" })],
  ["non-object AI output", createFakeAi("not json")],
]) {
  test(`falls back to the editable template: ${label}`, async () => {
    const world = testWorld();
    const studio = createStudio(world.db, ai);
    const draft = await studio.createDraft(world.actor("thando"), "production_plan", planInput);
    assert.equal(draft.source, "template");
    assert.equal(draft.notice, templateNotice);
    assert.deepEqual(draft.content, planTemplate(validatePlanInput(planInput)));
    assert.deepEqual(draft.content.captions.map((caption) => caption.platform), ["TikTok", "YouTube"]);
    assert.equal(draft.content.clipIdeas.length, 3);
  });
}

test("the template flow completes: edit, approve, then locked", async () => {
  const world = testWorld();
  const studio = createStudio(world.db, disabledAi);
  const thando = world.actor("thando");
  const draft = await studio.createDraft(thando, "production_plan", planInput);
  const edited = studio.update(thando, draft.id, { ...draft.content, title: "My own title" });
  assert.equal(edited.content.title, "My own title");
  assert.throws(() => studio.update(thando, draft.id, { ...draft.content, outline: [] }), { code: "VALIDATION" });
  const approved = studio.approve(thando, draft.id);
  assert.equal(approved.status, "approved");
  assert.throws(() => studio.update(thando, draft.id, draft.content), { code: "INVALID_TRANSITION" });
});

test("briefs belong to the manager's business; others cannot see them", async () => {
  const world = testWorld();
  const studio = createStudio(world.db, disabledAi);
  const manager = world.actor("dlamini");
  const brief = await studio.createDraft(manager, "brief", briefInput);
  assert.equal(brief.businessId, "car-wash");
  assert.equal(brief.content.title, "Creative brief: Weekend car wash special");
  await assert.rejects(studio.createDraft(world.actor("thando"), "brief", briefInput), { code: "FORBIDDEN" });
  await assert.rejects(studio.createDraft(manager, "production_plan", planInput), { code: "FORBIDDEN" });
  assert.throws(() => studio.get(world.actor("thando"), brief.id), { code: "NOT_FOUND" });
  assert.throws(() => studio.get(world.actor("cashier"), brief.id), { code: "NOT_FOUND" });
  assert.equal(studio.approvedBrief(manager, brief.id).ref.status, "draft");
});

test("input is required and validated", async () => {
  const world = testWorld();
  const studio = createStudio(world.db, disabledAi);
  await assert.rejects(studio.createDraft(world.actor("thando"), "production_plan", { goal: "x" }), { code: "VALIDATION" });
  await assert.rejects(studio.createDraft(world.actor("thando"), "song", planInput), { code: "VALIDATION" });
});
