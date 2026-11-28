import { download, image, readBody, readJson } from "../http.mjs";
import { AcademyError } from "../domains/academy/academy.ts";
import { imageType, maxAssetBytes } from "../domains/vault/vault.ts";

export function academyRoutes(router, { academy }) {
  // Public catalogue and course pages (lesson text needs enrolment).
  router.get("/api/academy/courses", (ctx) => [200, academy.catalogue({ category: ctx.url.searchParams.get("category") ?? undefined })]);
  router.get("/api/academy/courses/:id", (ctx) => [200, academy.view(ctx.optionalActor(), ctx.params.id)]);

  // Learners
  router.get("/api/academy/me", (ctx) => [200, academy.mine(ctx.actor())]);
  router.post("/api/academy/courses/:id/enrol", (ctx) => [200, academy.enrol(ctx.actor(), ctx.params.id)]);
  router.post("/api/academy/courses/:id/lessons/:lessonId/complete", (ctx) =>
    [200, academy.completeLesson(ctx.actor(), ctx.params.id, ctx.params.lessonId)]);
  router.post("/api/academy/courses/:id/submission", async (ctx) => {
    const actor = ctx.actor();
    if (ctx.request.headers["content-type"] !== "application/octet-stream") {
      throw new AcademyError("VALIDATION", "Send the file bytes as application/octet-stream.");
    }
    const content = await readBody(ctx.request, maxAssetBytes, new AcademyError("VALIDATION", "Files must be 5 MB or smaller."));
    const submission = academy.submitTask(actor, ctx.params.id, ctx.url.searchParams.get("filename") ?? "",
      content, ctx.url.searchParams.get("note") ?? "");
    return [201, submission];
  });

  // Instructors
  router.get("/api/teach/courses", (ctx) => [200, academy.teaching(ctx.actor())]);
  router.post("/api/teach/courses", async (ctx) => [201, academy.createCourse(ctx.actor(), await readJson(ctx.request, 128 * 1024))]);
  router.get("/api/teach/courses/:id", (ctx) => [200, academy.teachView(ctx.actor(), ctx.params.id)]);
  router.put("/api/teach/courses/:id", async (ctx) =>
    [200, academy.updateCourse(ctx.actor(), ctx.params.id, await readJson(ctx.request, 128 * 1024))]);
  router.post("/api/teach/courses/:id/submit", async (ctx) =>
    [200, academy.submitForReview(ctx.actor(), ctx.params.id, (await readJson(ctx.request, 1024)).rightsDeclared)]);
  router.post("/api/teach/courses/:id/withdraw", (ctx) => [200, academy.withdraw(ctx.actor(), ctx.params.id)]);
  router.post("/api/teach/submissions/:id/review", async (ctx) =>
    [200, academy.review(ctx.actor(), ctx.params.id, await readJson(ctx.request, 8 * 1024))]);
  router.get("/api/academy/submissions/:id/file", (ctx) => {
    const asset = academy.submissionFile(ctx.actor(), ctx.params.id);
    return download(asset.content, asset.metadata.filename);
  });
  router.get("/api/academy/submissions/:id/preview", (ctx) => {
    const asset = academy.submissionFile(ctx.actor(), ctx.params.id);
    const type = imageType(asset.content);
    if (!type) throw new AcademyError("NOT_FOUND", "No preview for this file type.");
    return image(asset.content, type);
  });

  // Admins
  router.get("/api/admin/courses", (ctx) => [200, academy.reviewQueue(ctx.actor(), ctx.url.searchParams.get("status") ?? "in_review")]);
  router.get("/api/admin/courses/:id", (ctx) => [200, academy.view(ctx.actor(), ctx.params.id)]);
  router.post("/api/admin/courses/:id/decision", async (ctx) =>
    [200, academy.decide(ctx.actor(), ctx.params.id, await readJson(ctx.request, 4 * 1024))]);
  router.post("/api/admin/instructors", async (ctx) =>
    [201, academy.grantInstructor(ctx.actor(), (await readJson(ctx.request, 1024)).handle)]);
}
