import { createLimiter, HttpError, readJson } from "../http.mjs";
import { validateNeed } from "../domains/marketplace/matching.ts";
import { categories, provinces } from "../domains/marketplace/catalog.ts";

export function jobRoutes(router, { accounts, hub, studio, bookings, jobs, reviews, trust, matching, config }) {
  const limit = createLimiter({
    max: config.matchesPerHour, windowMs: 60 * 60 * 1000,
    message: "You've asked for a lot of suggestions this hour. Try again later, or browse the directory.",
  });
  const brief = (actor, briefId) =>
    typeof briefId === "string" && briefId ? studio.approvedBrief(actor, briefId).ref : undefined;

  /** What a business sees about each applicant before hiring. */
  function applicant(application) {
    const creatorId = application.creatorId;
    const rating = reviews.summary(creatorId, 0);
    return {
      ...application,
      creator: {
        name: accounts.displayNames([creatorId]).get(creatorId) ?? "Creator",
        handle: hub.handleFor(creatorId) ?? null,
        idVerified: trust.isIdVerified(creatorId),
        completedJobs: bookings.forCreator(creatorId).filter((booking) => booking.status === "approved").length,
        rating: rating.average,
        reviewCount: rating.count,
      },
      portfolioUrls: application.portfolio.map((id) => `/api/public/media/${encodeURIComponent(id)}`),
    };
  }

  router.get("/api/catalog", () => [200, { categories, provinces }]);

  router.get("/api/jobs", (ctx) => {
    const actor = ctx.actor();
    const mine = ctx.url.searchParams.get("mine") === "1";
    return [200, mine ? jobs.listMine(actor) : jobs.listOpen({
      category: ctx.url.searchParams.get("category") ?? undefined,
      province: ctx.url.searchParams.get("province") ?? undefined,
    })];
  });

  router.post("/api/jobs", async (ctx) => {
    const actor = ctx.actor();
    const body = await readJson(ctx.request, 16 * 1024);
    return [201, jobs.post(actor, body, brief(actor, body.briefId))];
  });

  router.get("/api/jobs/:id", (ctx) => {
    const view = jobs.view(ctx.actor(), ctx.params.id);
    return [200, { ...view, applications: view.applications.map(applicant) }];
  });

  router.post("/api/jobs/:id/close", (ctx) => [200, jobs.close(ctx.actor(), ctx.params.id)]);

  router.post("/api/jobs/:id/applications", async (ctx) => {
    const body = await readJson(ctx.request, 8 * 1024);
    return [201, jobs.apply(ctx.actor(), ctx.params.id, body)];
  });

  /** AI suggestions for a job: verified creators who haven't applied yet. Business only. */
  router.post("/api/jobs/:id/suggestions", async (ctx) => {
    const actor = ctx.actor();
    const view = jobs.view(actor, ctx.params.id);
    if (view.viewerRole !== "business") throw new HttpError("FORBIDDEN", "Only the business that posted the job can see suggestions.", 403);
    limit(`match:${actor.userId}`);
    const { job } = view;
    const applied = new Set(view.applications.map((application) => hub.handleFor(application.creatorId)).filter(Boolean));
    const result = await matching.suggest({
      text: `${job.title}. ${job.description} Deliverables: ${job.deliverables}`,
      category: job.category, province: job.province || undefined, budgetCents: job.budgetCents,
    }, { exclude: applied });
    const invited = new Set(view.invitedHandles);
    return [200, { ...result, matches: result.matches.map((match) => ({ ...match, invited: invited.has(match.handle) })) }];
  });

  router.post("/api/jobs/:id/invites", async (ctx) => {
    const body = await readJson(ctx.request, 2 * 1024);
    return [201, jobs.invite(ctx.actor(), ctx.params.id, body.handle)];
  });
  router.get("/api/invitations", (ctx) => [200, jobs.invitations(ctx.actor())]);

  /** "Find me a creator": describe the need; get suggestions and a drafted job post. Signed-in only. */
  router.post("/api/match", async (ctx) => {
    const actor = ctx.actor();
    const need = validateNeed(await readJson(ctx.request, 4 * 1024));
    limit(`match:${actor.userId}`);
    return [200, await matching.suggest(need, { draftJob: true })];
  });

  router.get("/api/applications/mine", (ctx) => [200, jobs.myApplications(ctx.actor())]);
  router.post("/api/applications/:id/withdraw", (ctx) => [200, jobs.withdraw(ctx.actor(), ctx.params.id)]);
  router.post("/api/applications/:id/shortlist", (ctx) => [200, applicant(jobs.shortlist(ctx.actor(), ctx.params.id))]);
  router.post("/api/applications/:id/hire", async (ctx) => {
    const actor = ctx.actor();
    const body = await readJson(ctx.request, 4 * 1024).catch(() => ({}));
    const booking = jobs.hire(actor, ctx.params.id, brief(actor, body.briefId));
    return [201, { bookingId: booking.id }];
  });
}
