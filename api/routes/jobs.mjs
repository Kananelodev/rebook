import { readJson } from "../http.mjs";
import { categories, provinces } from "../domains/marketplace/catalog.ts";

export function jobRoutes(router, { accounts, hub, studio, bookings, jobs, reviews, trust }) {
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
