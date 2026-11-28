import { download, image, notFound, readBody } from "../http.mjs";
import { imageType, integrityNotice, maxAssetBytes, VaultError } from "../domains/vault/vault.ts";

export function vaultRoutes(router, { vault }) {
  router.post("/api/vault/assets", async (ctx) => {
    const actor = ctx.actor();
    if (ctx.request.headers["content-type"] !== "application/octet-stream") {
      throw new VaultError("VALIDATION", "Send the original bytes as application/octet-stream.");
    }
    const content = await readBody(ctx.request, maxAssetBytes,
      new VaultError("TOO_LARGE", "Files must be 5 MiB or smaller."));
    const params = ctx.url.searchParams;
    return [201, vault.save(actor, params.get("filename") ?? "", content, {
      project: params.get("project") ?? undefined,
      version: params.get("version") ?? undefined,
      publicationUrl: params.get("publicationUrl") ?? undefined,
    })];
  });

  router.get("/api/vault/assets", (ctx) => {
    const actor = ctx.actor();
    return [200, { notice: integrityNotice, usage: vault.usage(actor), assets: vault.listForOwner(actor) }];
  });

  router.get("/api/vault/export", (ctx) => {
    const archive = vault.exportForOwner(ctx.actor());
    return download(Buffer.from(JSON.stringify(archive, null, 2)),
      `rebook-vault-${archive.exportedAt.slice(0, 10)}.json`, "application/json; charset=utf-8");
  });

  const owned = (ctx) => {
    const asset = vault.findForOwner(ctx.actor(), ctx.params.id);
    if (!asset) throw notFound("That file is not in your Vault.");
    return asset;
  };

  router.get("/api/vault/assets/:id", (ctx) => [200, owned(ctx).metadata]);
  router.get("/api/vault/assets/:id/download", (ctx) => {
    const asset = owned(ctx);
    return download(asset.content, asset.metadata.filename);
  });
  /** Inline preview for the owner, images only. */
  router.get("/api/vault/assets/:id/preview", (ctx) => {
    const asset = owned(ctx);
    const type = imageType(asset.content);
    if (!type) throw notFound("No preview for this file type.");
    return image(asset.content, type);
  });
}
