/**
 * Studio AI (D5). One adapter, two structured prompts:
 *  - production_plan: serves the creator (outline, checklist, schedule, clip ideas, captions)
 *  - brief: serves a business (objective, audience, deliverables...)
 * Drafts move draft → approved. Humans edit before approving; nothing is
 * published or sent without approval. If AI is off, fails, times out or returns
 * an invalid shape, the editable template is used with a clear notice.
 * AI never produces prices, fees or payouts: the content schemas have no such fields.
 */
import { randomUUID } from "node:crypto";
import type { Db } from "../../adapters/db.ts";
import type { AiClient } from "../../adapters/ai/gemini.ts";
import { type Actor, requireBusinessRole, requireRole } from "../accounts/accounts.ts";

export type DraftKind = "production_plan" | "brief";

type ErrorCode = "VALIDATION" | "NOT_FOUND" | "INVALID_TRANSITION";

export class StudioError extends Error {
  readonly code: ErrorCode;

  constructor(code: ErrorCode, message: string) {
    super(message);
    this.name = "StudioError";
    this.code = code;
  }
}

export const platforms = ["TikTok", "Instagram", "YouTube", "Facebook", "LinkedIn", "X"] as const;

export interface PlanInput {
  project: string;
  goal: string;
  budget: string;
  equipment: string;
  audience: string;
  platforms: string[];
}

export interface PlanContent {
  title: string;
  summary: string;
  outline: string[];
  checklist: string[];
  schedule: { when: string; task: string }[];
  clipIdeas: string[];
  captions: { platform: string; text: string }[];
}

export interface BriefInput {
  product: string;
  goal: string;
  audience: string;
  deliverables: string;
  timeline: string;
  location: string;
}

export interface BriefContent {
  title: string;
  objective: string;
  audience: string;
  keyMessages: string[];
  deliverables: string[];
  mandatories: string[];
  timeline: string;
}

export const templateNotice = "AI wasn't available, so this is an editable template filled in from your answers. Review every field before approving.";
export const aiNotice = "Drafted with AI. Check facts, names and claims, and edit anything before approving.";

// ---------------------------------------------------------------------------
// Validation helpers (used for user input, AI output and human edits)

function str(value: unknown, field: string, max: number, required = true): string {
  const text = typeof value === "string" ? value.trim() : "";
  if (required && !text) throw new StudioError("VALIDATION", `Fill in ${field}.`);
  if (text.length > max || /[\x00-\x09\x0b\x0c\x0e-\x1f\x7f]/u.test(text)) {
    throw new StudioError("VALIDATION", `Keep ${field} under ${max} characters.`);
  }
  return text;
}

function list(value: unknown, field: string, { min = 1, max = 12, itemMax = 300 } = {}): string[] {
  if (!Array.isArray(value)) throw new StudioError("VALIDATION", `${field} must be a list.`);
  const items = value.map((entry) => str(entry, field, itemMax, false)).filter(Boolean);
  if (items.length < min || items.length > max) {
    throw new StudioError("VALIDATION", `${field} needs ${min} to ${max} entries.`);
  }
  return items;
}

export function validatePlanInput(input: Record<string, unknown>): PlanInput {
  const chosen = Array.isArray(input.platforms) ? input.platforms.filter((p): p is string =>
    typeof p === "string" && (platforms as readonly string[]).includes(p)) : [];
  return {
    project: str(input.project, "what the project is", 200),
    goal: str(input.goal, "the goal", 300),
    budget: str(input.budget, "the budget", 80, false),
    equipment: str(input.equipment, "your equipment", 300, false),
    audience: str(input.audience, "the audience", 200, false),
    platforms: chosen.length ? [...new Set(chosen)] : ["Instagram", "TikTok"],
  };
}

export function validateBriefInput(input: Record<string, unknown>): BriefInput {
  return {
    product: str(input.product, "what you are promoting", 200),
    goal: str(input.goal, "the goal", 300),
    audience: str(input.audience, "the audience", 200, false),
    deliverables: str(input.deliverables, "the deliverables", 300, false),
    timeline: str(input.timeline, "the timeline", 120, false),
    location: str(input.location, "the location", 120, false),
  };
}

export function validatePlanContent(value: unknown): PlanContent {
  const content = (value ?? {}) as Record<string, unknown>;
  if (!Array.isArray(content.schedule) || !Array.isArray(content.captions)) {
    throw new StudioError("VALIDATION", "The plan needs a schedule and captions.");
  }
  return {
    title: str(content.title, "the title", 120),
    summary: str(content.summary, "the summary", 600),
    outline: list(content.outline, "The outline"),
    checklist: list(content.checklist, "The checklist", { max: 20 }),
    schedule: content.schedule.slice(0, 14).map((entry: any) => ({
      when: str(entry?.when, "each schedule step's timing", 60),
      task: str(entry?.task, "each schedule step's task", 200),
    })),
    clipIdeas: list(content.clipIdeas, "Clip ideas", { max: 6 }),
    captions: content.captions.slice(0, 6).map((entry: any) => ({
      platform: str(entry?.platform, "each caption's platform", 30),
      text: str(entry?.text, "each caption", 2200),
    })),
  };
}

export function validateBriefContent(value: unknown): BriefContent {
  const content = (value ?? {}) as Record<string, unknown>;
  return {
    title: str(content.title, "the title", 120),
    objective: str(content.objective, "the objective", 600),
    audience: str(content.audience, "the audience", 300),
    keyMessages: list(content.keyMessages, "Key messages", { max: 6 }),
    deliverables: list(content.deliverables, "Deliverables", { max: 10 }),
    mandatories: list(content.mandatories, "Must-haves", { min: 0, max: 10 }),
    timeline: str(content.timeline, "the timeline", 200),
  };
}

// ---------------------------------------------------------------------------
// Templates (the synthetic fallback: deterministic and built only from the input)

const captionStyle: Record<string, (p: PlanInput) => string> = {
  TikTok: (p) => `POV: ${p.project.toLowerCase()} 🎬 ${p.goal}. Follow for part 2! #fyp #SouthAfrica #creator`,
  Instagram: (p) => `Behind the scenes of ${p.project}. ${p.goal}.\n\nSave this for later and tell me what you'd like to see next 👇\n#creatorlife #mzansi #behindthescenes`,
  YouTube: (p) => `${p.project}: the full story\n\nIn this video: ${p.goal}. Shot on ${p.equipment || "a smartphone"}.\n\nChapters in the description. Subscribe for the next one.`,
  Facebook: (p) => `New project: ${p.project}! ${p.goal}. Share with someone who'd love this.`,
  LinkedIn: (p) => `I just wrapped ${p.project}. The goal: ${p.goal}. Here's what I learned producing it${p.budget ? ` on a ${p.budget} budget` : ""}.`,
  X: (p) => `Made ${p.project} — ${p.goal}. Thread on how it came together 🧵`,
};

export function planTemplate(p: PlanInput): PlanContent {
  return {
    title: `Production plan: ${p.project}`,
    summary: `${p.project}, aimed at ${p.audience || "your audience"}. Goal: ${p.goal}.` +
      `${p.budget ? ` Budget: ${p.budget}.` : ""}${p.equipment ? ` Kit: ${p.equipment}.` : ""}`,
    outline: [
      "Hook (first 3 seconds): show the most striking moment first",
      `Context: why ${p.project} matters to ${p.audience || "your audience"}`,
      "Main content: 3 key moments or talking points",
      "Proof: a result, a reaction or a before-and-after",
      "Call to action: follow, book or visit",
    ],
    checklist: [
      ...(p.equipment ? [`Charge and test: ${p.equipment}`] : ["Charge your phone and clear storage"]),
      "Clean the lens and lock exposure and focus",
      "Record 10 seconds of room tone for clean audio edits",
      "Shoot wide, medium and close-up of every key moment",
      "Capture vertical (9:16) versions for short-form clips",
      "Get written permission from anyone recognisable on camera",
      "Back up the originals to your Rebook Vault the same day",
    ],
    schedule: [
      { when: "Day 1", task: "Finalise the outline, locations and shot list" },
      { when: "Day 2", task: "Shoot the main content and B-roll" },
      { when: "Day 3", task: "Edit the main piece; upload originals to the Vault" },
      { when: "Day 4", task: "Cut 3 short clips and write captions" },
      { when: "Day 5", task: `Publish on ${p.platforms.join(", ")} and reply to comments` },
    ],
    clipIdeas: [
      `The 15-second "before and after" of ${p.project}`,
      "One surprising thing that went wrong (and how you fixed it)",
      `A quick tip for ${p.audience || "your audience"} taken from the main piece`,
    ],
    captions: p.platforms.map((platform) => ({ platform, text: (captionStyle[platform] ?? captionStyle.Instagram)(p) })),
  };
}

export function briefTemplate(b: BriefInput): BriefContent {
  return {
    title: `Creative brief: ${b.product}`,
    objective: b.goal,
    audience: b.audience || "Local customers within driving distance",
    keyMessages: [
      `Why ${b.product} is worth choosing today`,
      "Friendly, local and reliable",
      "A clear next step: visit, call or book",
    ],
    deliverables: b.deliverables
      ? b.deliverables.split(/[,;\n]/).map((entry) => entry.trim()).filter(Boolean).slice(0, 10)
      : ["10 edited photos (landscape and vertical)", "One 30-second vertical video"],
    mandatories: [
      "Show the logo or storefront at least once",
      "No identifiable customers without their written consent",
      ...(b.location ? [`Shoot on location: ${b.location}`] : []),
    ],
    timeline: b.timeline || "Delivery within 7 days of booking",
  };
}

// ---------------------------------------------------------------------------
// Prompts and response schemas (Gemini structured output)

const stringArray = { type: "array", items: { type: "string" } };

const planSchema = {
  type: "object",
  properties: {
    title: { type: "string" },
    summary: { type: "string" },
    outline: stringArray,
    checklist: stringArray,
    schedule: { type: "array", items: { type: "object", properties: { when: { type: "string" }, task: { type: "string" } }, required: ["when", "task"] } },
    clipIdeas: stringArray,
    captions: { type: "array", items: { type: "object", properties: { platform: { type: "string" }, text: { type: "string" } }, required: ["platform", "text"] } },
  },
  required: ["title", "summary", "outline", "checklist", "schedule", "clipIdeas", "captions"],
};

const briefSchema = {
  type: "object",
  properties: {
    title: { type: "string" },
    objective: { type: "string" },
    audience: { type: "string" },
    keyMessages: stringArray,
    deliverables: stringArray,
    mandatories: stringArray,
    timeline: { type: "string" },
  },
  required: ["title", "objective", "audience", "keyMessages", "deliverables", "mandatories", "timeline"],
};

const guardrails = "Write in plain, friendly South African English. Do not invent prices, fees, payouts, " +
  "statistics, brand names or people. Do not include personal contact details. Keep it practical for a small team.";

function planPrompt(p: PlanInput): string {
  return `You are a production assistant for an independent creator.\n${guardrails}\n` +
    `Create a production plan for this project.\nProject: ${p.project}\nGoal: ${p.goal}\n` +
    `Budget (context only, do not repeat as a price): ${p.budget || "not given"}\nEquipment: ${p.equipment || "a smartphone"}\n` +
    `Audience: ${p.audience || "not given"}\nPlatforms: ${p.platforms.join(", ")}\n` +
    "Return: a title; a 2–3 sentence summary; a 4–7 step outline; a 5–10 item shot or audio checklist; " +
    "a 3–7 step schedule (when + task); exactly 3 short-form clip ideas; and one caption per listed platform, " +
    "matching each platform's style and length.";
}

function briefPrompt(b: BriefInput, businessName: string): string {
  return `You are helping a small business (${businessName}) brief a freelance creator.\n${guardrails}\n` +
    `What to promote: ${b.product}\nGoal: ${b.goal}\nAudience: ${b.audience || "not given"}\n` +
    `Deliverables wanted: ${b.deliverables || "not given"}\nTimeline: ${b.timeline || "not given"}\nLocation: ${b.location || "not given"}\n` +
    "Return a creative brief: title, objective, audience, 2–5 key messages, a list of deliverables, " +
    "a list of must-haves (consent, branding, location), and a timeline.";
}

// ---------------------------------------------------------------------------

function toDraft(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    kind: row.kind as DraftKind,
    status: row.status as "draft" | "approved",
    source: row.source as "ai" | "template",
    notice: row.notice ? String(row.notice) : undefined,
    businessId: row.business_id ? String(row.business_id) : undefined,
    input: JSON.parse(String(row.input)),
    content: JSON.parse(String(row.content)),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
    approvedAt: row.approved_at ? String(row.approved_at) : undefined,
  };
}

export type Draft = ReturnType<typeof toDraft>;

export function createStudio(db: Db, ai: AiClient, log: (message: string) => void = () => {}) {
  function canAccess(actor: Actor, row: Record<string, unknown>): boolean {
    if (row.owner_id === actor.userId) return true;
    return Boolean(row.business_id) && actor.memberships.some((m) =>
      m.businessId === row.business_id && m.role === "manager");
  }

  function load(actor: Actor, id: string) {
    const row = db.prepare("SELECT * FROM studio_drafts WHERE id = ?").get(id);
    if (!row || !canAccess(actor, row)) throw new StudioError("NOT_FOUND", "That draft does not exist.");
    return row;
  }

  async function generate<T>(prompt: string, schema: object, validate: (value: unknown) => T, fallback: () => T) {
    if (!ai.enabled) return { content: fallback(), source: "template" as const, notice: templateNotice };
    try {
      const content = validate(await ai.generateJson(prompt, schema));
      return { content, source: "ai" as const, notice: aiNotice };
    } catch (error) {
      log(`Studio AI fell back to the template: ${(error as Error).message}`);
      return { content: fallback(), source: "template" as const, notice: templateNotice };
    }
  }

  return {
    get aiEnabled() {
      return ai.enabled;
    },

    async createDraft(actor: Actor, kind: unknown, rawInput: unknown, now = new Date()): Promise<Draft> {
      const input = (rawInput && typeof rawInput === "object" ? rawInput : {}) as Record<string, unknown>;
      let businessId: string | null = null;
      let result;
      let cleanInput;
      if (kind === "production_plan") {
        requireRole(actor, "creator");
        cleanInput = validatePlanInput(input);
        const plan = cleanInput;
        result = await generate(planPrompt(plan), planSchema, validatePlanContent, () => planTemplate(plan));
      } else if (kind === "brief") {
        const membership = actor.memberships.find((m) => m.role === "manager");
        if (!membership) requireRole(actor, "manager");
        businessId = membership!.businessId;
        requireBusinessRole(actor, businessId, "manager");
        cleanInput = validateBriefInput(input);
        const brief = cleanInput;
        result = await generate(briefPrompt(brief, membership!.businessName), briefSchema, validateBriefContent,
          () => briefTemplate(brief));
      } else {
        throw new StudioError("VALIDATION", "Choose a production plan or a brief.");
      }
      const id = randomUUID();
      const at = now.toISOString();
      db.prepare(`INSERT INTO studio_drafts (id, owner_id, business_id, kind, status, source, notice, input, content,
        created_at, updated_at) VALUES (?, ?, ?, ?, 'draft', ?, ?, ?, ?, ?, ?)`)
        .run(id, actor.userId, businessId, kind, result.source, result.notice, JSON.stringify(cleanInput),
          JSON.stringify(result.content), at, at);
      return toDraft(load(actor, id));
    },

    list(actor: Actor): Draft[] {
      const businessIds = actor.memberships.filter((m) => m.role === "manager").map((m) => m.businessId);
      const placeholders = businessIds.map(() => "?").join(",");
      return db.prepare(`SELECT * FROM studio_drafts WHERE owner_id = ?
        ${businessIds.length ? `OR business_id IN (${placeholders})` : ""} ORDER BY updated_at DESC`)
        .all(actor.userId, ...businessIds).map(toDraft);
    },

    get(actor: Actor, id: string): Draft {
      return toDraft(load(actor, id));
    },

    update(actor: Actor, id: string, content: unknown, now = new Date()): Draft {
      const row = load(actor, id);
      if (row.status !== "draft") throw new StudioError("INVALID_TRANSITION", "Approved drafts can't be edited. Start a new draft.");
      const clean = row.kind === "production_plan" ? validatePlanContent(content) : validateBriefContent(content);
      db.prepare("UPDATE studio_drafts SET content = ?, updated_at = ? WHERE id = ?")
        .run(JSON.stringify(clean), now.toISOString(), id);
      return toDraft(load(actor, id));
    },

    approve(actor: Actor, id: string, now = new Date()): Draft {
      const row = load(actor, id);
      if (row.status === "approved") return toDraft(row);
      db.prepare("UPDATE studio_drafts SET status = 'approved', approved_at = ?, updated_at = ? WHERE id = ?")
        .run(now.toISOString(), now.toISOString(), id);
      return toDraft(load(actor, id));
    },

    remove(actor: Actor, id: string): void {
      load(actor, id);
      db.prepare("DELETE FROM studio_drafts WHERE id = ?").run(id);
    },

    /** An approved brief as the booking domain's BriefRef. */
    approvedBrief(actor: Actor, id: string) {
      const draft = toDraft(load(actor, id));
      if (draft.kind !== "brief" || !draft.businessId) throw new StudioError("VALIDATION", "Attach a business brief.");
      return {
        ref: { id: draft.id, businessId: draft.businessId, status: draft.status },
        title: (draft.content as BriefContent).title,
      };
    },
  };
}

export type Studio = ReturnType<typeof createStudio>;
