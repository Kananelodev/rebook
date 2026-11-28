import { createLimiter, download, image, readBody, readJson } from "../http.mjs";
import { maxAssetBytes } from "../domains/vault/vault.ts";
import { TrustError } from "../domains/trust/verification.ts";

export function trustRoutes(router, { trust }) {
  // Codes cost money once a real SMS/email provider is plugged in: keep sends modest.
  const sendLimit = createLimiter({ max: 5, windowMs: 60 * 60 * 1000, message: "You've asked for a lot of codes. Try again in an hour." });

  router.get("/api/trust/me", (ctx) => [200, trust.status(ctx.actor())]);

  router.post("/api/trust/contact/:channel/send", async (ctx) => {
    const actor = ctx.actor();
    const body = await readJson(ctx.request, 1024);
    sendLimit(`code:${actor.userId}:${ctx.params.channel}`);
    return [200, await trust.sendCode(actor, ctx.params.channel, body.phone)];
  });
  router.post("/api/trust/contact/:channel/confirm", async (ctx) =>
    [200, trust.confirmCode(ctx.actor(), ctx.params.channel, (await readJson(ctx.request, 1024)).code)]);

  router.post("/api/trust/person", async (ctx) => [201, trust.startPerson(ctx.actor(), await readJson(ctx.request, 4096))]);
  router.post("/api/trust/business", async (ctx) => [201, trust.startBusiness(ctx.actor(), await readJson(ctx.request, 4096))]);

  router.post("/api/trust/verifications/:id/documents/:kind", async (ctx) => {
    const actor = ctx.actor();
    if (ctx.request.headers["content-type"] !== "application/octet-stream") {
      throw new TrustError("VALIDATION", "Send the photo as application/octet-stream.");
    }
    const content = await readBody(ctx.request, maxAssetBytes, new TrustError("VALIDATION", "Upload a file up to 5 MB."));
    return [200, trust.addDocument(actor, ctx.params.id, ctx.params.kind, content)];
  });
  router.post("/api/trust/verifications/:id/submit", (ctx) => [200, trust.submit(ctx.actor(), ctx.params.id)]);

  router.post("/api/reports", async (ctx) => [201, trust.report(ctx.actor(), await readJson(ctx.request, 4096))]);

  // Admin only (each call checks the admin role)
  router.get("/api/admin/verifications", (ctx) => [200, trust.queue(ctx.actor(), ctx.url.searchParams.get("status") ?? "pending")]);
  router.get("/api/admin/verifications/:id/documents/:kind", (ctx) => {
    const doc = trust.document(ctx.actor(), ctx.params.id, ctx.params.kind);
    return doc.contentType === "application/pdf"
      ? download(doc.content, `${ctx.params.kind}.pdf`, "application/pdf")
      : image(doc.content, doc.contentType);
  });
  router.post("/api/admin/verifications/:id/decision", async (ctx) => {
    const body = await readJson(ctx.request, 2048);
    return [200, trust.decide(ctx.actor(), ctx.params.id, body.decision, body.reason)];
  });
  router.get("/api/admin/reports", (ctx) => [200, trust.reports(ctx.actor(), ctx.url.searchParams.get("status") ?? "open")]);
  router.post("/api/admin/reports/:id/resolve", async (ctx) => {
    const actor = ctx.actor();
    const { outcome, note } = await readJson(ctx.request, 4096);
    return [200, trust.resolveReport(actor, ctx.params.id, outcome, new Date(), note)];
  });
}
