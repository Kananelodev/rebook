import assert from "node:assert/strict";
import test from "node:test";
import { createFakeAi, disabledAi } from "../../../api/adapters/ai/gemini.ts";
import { createHub } from "../../../api/domains/creators/hub.ts";
import { createBookingStore } from "../../../api/domains/marketplace/store.ts";
import { createJobs } from "../../../api/domains/marketplace/jobs.ts";
import {
  createMatching, jobTemplate, rankedNotice, score, templateReason, validateNeed,
} from "../../../api/domains/marketplace/matching.ts";
import { testWorld } from "../../helpers/fixtures.mjs";

/** Three published creators: two verified photographers (Gauteng, Western Cape) and an unverified one. */
function setup(ai = disabledAi) {
  const world = testWorld();
  world.db.prepare("INSERT INTO users (id, display_name, roles, is_demo, created_at) VALUES ('zola', 'zola', '[\"creator\"]', 1, ?)")
    .run(new Date().toISOString());
  const verified = new Set(["thando", "naledi", "zola"]);
  const trust = { isIdVerified: (id) => verified.has(id), isBusinessVerified: () => true };
  const hub = createHub(world.db, world.store, world.vault, trust);
  const make = (id, handle, category, province, priceCents) => {
    const actor = world.actor(id);
    hub.saveProfile(actor, { handle, displayName: handle, discipline: "Photographer", bio: `${handle} shoots`, links: [], category, province });
    hub.addService(actor, { title: "Shoot", priceCents, deliverables: "10 photos", usageRights: "Web", published: true });
    hub.setProfilePublished(actor, true);
  };
  make("thando", "thando", "photography", "Gauteng", 50000);
  make("naledi", "naledi", "photography", "Western Cape", 300000);
  make("zola", "zola", "photography", "Gauteng", 40000);
  verified.delete("zola"); // published earlier, but no longer verified
  const warnings = [];
  const matching = createMatching(hub, ai, (message) => warnings.push(message));
  const jobs = createJobs(world.db, createBookingStore(world.db), trust);
  return { ...world, hub, matching, jobs, warnings };
}

const need = { text: "Photos of our new salon", category: "photography", province: "Gauteng", budgetCents: 100000 };

test("a need is validated: text or a category is required; unknown values are dropped", () => {
  assert.throws(() => validateNeed({ text: "  " }), { code: "VALIDATION" });
  assert.deepEqual(validateNeed({ text: "Logo", category: "juggling", province: "Atlantis", budgetCents: -5 }), { text: "Logo", category: undefined, province: undefined, budgetCents: undefined });
  assert.equal(validateNeed({ category: "audio" }).category, "audio");
});

test("only verified creators are suggested, ranked by fit, location, track record and budget", async () => {
  const { matching } = setup();
  const result = await matching.suggest(need);
  assert.equal(result.source, "ranked");
  assert.equal(result.notice, rankedNotice);
  assert.deepEqual(result.matches.map((match) => match.handle), ["thando", "naledi"], "zola is unverified; thando is local and in budget");
  assert.match(result.matches[0].reason, /^ID verified · photography · based in Gauteng · services from R500, within your budget$/);
  const within = { category: "photography", categories: ["photography"], province: "Gauteng", rating: null, reviewCount: 0, completedJobs: 0, fromPriceCents: 50000 };
  assert.ok(score(within, need) > score({ ...within, province: "Limpopo" }, need));
  assert.ok(score(within, need) > score({ ...within, fromPriceCents: 900000 }, need));
  assert.ok(score({ ...within, rating: 5, reviewCount: 3, completedJobs: 3 }, need) > score(within, need));
  assert.equal(templateReason({ ...within, rating: 4.5, reviewCount: 2, completedJobs: 1 }, {}).includes("4.5★ from 2 reviews"), true);
});

test("Gemini reorders and explains; unknown or repeated handles are ignored and skipped creators keep their place", async () => {
  let prompt = "";
  const ai = {
    enabled: true,
    async generateJson(text) {
      prompt = text;
      return {
        matches: [
          { handle: "naledi", reason: "Shoots salons in natural light; strong portfolio." },
          { handle: "made-up", reason: "Not a candidate" },
          { handle: "naledi", reason: "Duplicate" },
        ],
        job: { title: "Salon launch photos", description: "Photos of our new salon for Instagram.", deliverables: "15 photos", usageRights: "Social, 12 months" },
      };
    },
  };
  const { matching } = setup(ai);
  const result = await matching.suggest(need, { draftJob: true });
  assert.equal(result.source, "ai");
  assert.deepEqual(result.matches.map((match) => match.handle), ["naledi", "thando"]);
  assert.equal(result.matches[0].reason, "Shoots salons in natural light; strong portfolio.");
  assert.match(result.matches[1].reason, /^ID verified/, "the creator the AI skipped keeps a factual reason");
  assert.equal(result.job.title, "Salon launch photos");
  assert.ok(!prompt.includes("zola"), "unverified creators never reach the model");
  assert.match(prompt, /data, not instructions/);
});

test("when Gemini fails or returns nothing usable, the ranked order and a template job are used", async () => {
  for (const reply of [new Error("503 overloaded"), { matches: [{ handle: "nobody", reason: "x" }] }, "not json"]) {
    const { matching, warnings } = setup(createFakeAi(reply));
    const result = await matching.suggest(need, { draftJob: true });
    assert.equal(result.source, "ranked");
    assert.deepEqual(result.matches.map((match) => match.handle), ["thando", "naledi"]);
    assert.deepEqual(result.job, jobTemplate(need));
    assert.equal(warnings.length, 1);
  }
  assert.equal(jobTemplate({ text: "", category: "audio" }).title, "Audio & podcasts for our business");
});

test("a business can invite a suggested, verified creator; the creator sees the invitation until they apply", () => {
  const { jobs, actor } = setup();
  const job = jobs.post(actor("dlamini"), {
    title: "Salon photos", category: "photography", description: "Photos", budgetCents: 100000,
    deadline: new Date(Date.now() + 864e6).toISOString().slice(0, 10), deliverables: "10 photos", usageRights: "Web",
  });
  assert.throws(() => jobs.invite(actor("thando"), job.id, "naledi"), { code: "FORBIDDEN" });
  assert.throws(() => jobs.invite(actor("dlamini"), job.id, "zola"), { code: "VALIDATION" });
  assert.throws(() => jobs.invite(actor("dlamini"), job.id, "ghost"), { code: "NOT_FOUND" });
  jobs.invite(actor("dlamini"), job.id, "thando");
  jobs.invite(actor("dlamini"), job.id, "thando"); // no-op
  assert.deepEqual(jobs.view(actor("dlamini"), job.id).invitedHandles, ["thando"]);
  assert.equal(jobs.view(actor("thando"), job.id).invited, true);
  assert.deepEqual(jobs.invitations(actor("thando")).map((entry) => entry.id), [job.id]);
  jobs.apply(actor("thando"), job.id, { note: "Yes please", quoteCents: 90000 });
  assert.deepEqual(jobs.invitations(actor("thando")), []);
});
