import assert from "node:assert/strict";
import test from "node:test";
import { createStudio } from "../../../api/domains/studio/drafts.mjs";
import { configuredStudioGenerator } from "../../../api/adapters/studio-ai.mjs";

const creator = { userId: "thando", roles: ["creator"], memberships: [] };
const manager = { userId: "manager", roles: ["manager"], memberships: [{ businessId: "wash", role: "manager" }] };
const project = {
  kind: "production-plan", goal: "Podcast episode", equipment: "Phone and two microphones",
  platforms: "YouTube and Instagram", budgetCents: 50000,
};

test("disabled, failing and malformed generation use an editable template", async () => {
  for (const generate of [undefined, async () => { throw new Error("timeout"); }, async () => ({ captions: "" })]) {
    const studio = createStudio({ generate, businessId: "wash" });
    const draft = await studio.draft(creator, project);
    assert.equal(draft.source, "template");
    assert.equal(draft.status, "draft");
    assert.match(draft.content.checklist, /Phone and two microphones/);
    const changed = studio.edit(creator, draft.id, { ...draft.content, captions: "My edited caption" });
    assert.equal(changed.content.captions, "My edited caption");
    assert.equal(studio.approve(creator, draft.id).status, "approved");
    assert.throws(() => studio.edit(creator, draft.id, changed.content), { code: "CONFLICT" });
  }
});

test("the optional provider produces validated, unpublished AI drafts", async () => {
  const api = configuredStudioGenerator({
    REBOOK_STUDIO_AI: "on", OPENAI_API_KEY: "test-key", OPENAI_STUDIO_MODEL: "test-model",
  }, async (url, request) => {
    assert.equal(url, "https://api.openai.com/v1/responses");
    const payload = JSON.parse(request.body);
    assert.equal(payload.store, false);
    assert.equal(payload.text.format.type, "json_object");
    assert.match(payload.instructions, /Never quote or invent prices, fees, or payouts/);
    assert.ok(request.signal instanceof AbortSignal);
    const data = { objective: "Show the car wash", audience: "Local drivers",
      deliverables: "Three photos", channels: "Instagram", approvalNotes: "Review images first" };
    return { ok: true, json: async () => ({
      status: "completed", output: [{ content: [{ type: "output_text", text: JSON.stringify(data) }] }],
    }) };
  });
  const studio = createStudio({ generate: api, businessId: "wash" });
  const brief = await studio.draft(manager, { ...project, kind: "brief" });
  assert.equal(brief.source, "ai");
  assert.equal(brief.status, "draft");
  assert.throws(() => studio.get(creator, brief.id), { code: "NOT_FOUND" });
  assert.throws(() => studio.bookingBrief(manager, brief.id), { code: "CONFLICT" });
  studio.approve(manager, brief.id);
  assert.deepEqual(studio.bookingBrief(manager, brief.id),
    { id: brief.id, businessId: "wash", status: "approved" });
  assert.equal(configuredStudioGenerator({ REBOOK_STUDIO_AI: "off" }), undefined);
});
