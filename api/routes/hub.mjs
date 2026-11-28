import { image, notFound, readJson } from "../http.mjs";

export function hubRoutes(router, { hub }) {
  // Creator's own Hub (signed in as a creator)
  router.get("/api/hub", (ctx) => [200, hub.ownView(ctx.actor())]);
  router.put("/api/hub/profile", async (ctx) => [200, hub.saveProfile(ctx.actor(), await readJson(ctx.request))]);
  router.post("/api/hub/publish", async (ctx) =>
    [200, hub.setProfilePublished(ctx.actor(), (await readJson(ctx.request)).published)]);

  router.post("/api/hub/items", async (ctx) => [201, await hub.addItem(ctx.actor(), await readJson(ctx.request))]);
  router.patch("/api/hub/items/:id", async (ctx) =>
    [200, hub.updateItem(ctx.actor(), ctx.params.id, await readJson(ctx.request))]);
  router.post("/api/hub/items/:id/publish", async (ctx) =>
    [200, await hub.publishItem(ctx.actor(), ctx.params.id, (await readJson(ctx.request)).permissionConfirmed)]);
  router.post("/api/hub/items/:id/unpublish", (ctx) => [200, hub.unpublishItem(ctx.actor(), ctx.params.id)]);
  router.delete("/api/hub/items/:id", (ctx) => {
    hub.deleteItem(ctx.actor(), ctx.params.id);
    return [204];
  });
  router.get("/api/hub/items/:id/media", (ctx) => {
    const media = hub.ownItemMedia(ctx.actor(), ctx.params.id);
    if (!media) throw notFound();
    return image(media.content, media.contentType);
  });

  router.post("/api/hub/services", async (ctx) => [201, hub.addService(ctx.actor(), await readJson(ctx.request))]);
  router.put("/api/hub/services/:id", async (ctx) =>
    [200, hub.updateService(ctx.actor(), ctx.params.id, await readJson(ctx.request))]);
  router.post("/api/hub/services/:id/publish", async (ctx) =>
    [200, hub.setServicePublished(ctx.actor(), ctx.params.id, (await readJson(ctx.request)).published)]);
  router.delete("/api/hub/services/:id", (ctx) => {
    hub.deleteService(ctx.actor(), ctx.params.id);
    return [204];
  });

  // Public, no sign-in needed
  router.get("/api/public/creators", (ctx) => [200, hub.listPublic(Object.fromEntries(ctx.url.searchParams))]);
  router.get("/api/public/creators/:handle", (ctx) => [200, hub.publicProfile(ctx.params.handle)]);
  router.get("/api/public/media/:id", (ctx) => {
    const media = hub.publicMedia(ctx.params.id);
    if (!media) throw notFound();
    return image(media.content, media.contentType, "public, max-age=300");
  });
}
