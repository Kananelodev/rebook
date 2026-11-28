import { readJson } from "../http.mjs";

export function studioRoutes(router, { studio }) {
  router.get("/api/studio/drafts", (ctx) => [200, studio.list(ctx.actor())]);
  router.post("/api/studio/drafts", async (ctx) => {
    const actor = ctx.actor();
    const body = await readJson(ctx.request, 16 * 1024);
    return [201, await studio.createDraft(actor, body.kind, body.input)];
  });
  router.get("/api/studio/drafts/:id", (ctx) => [200, studio.get(ctx.actor(), ctx.params.id)]);
  router.put("/api/studio/drafts/:id", async (ctx) =>
    [200, studio.update(ctx.actor(), ctx.params.id, (await readJson(ctx.request)).content)]);
  router.post("/api/studio/drafts/:id/approve", (ctx) => [200, studio.approve(ctx.actor(), ctx.params.id)]);
  router.delete("/api/studio/drafts/:id", (ctx) => {
    studio.remove(ctx.actor(), ctx.params.id);
    return [204];
  });
}
