import { createHash, randomUUID } from "node:crypto";
import { type Actor, requireRole } from "../accounts/demo-accounts.ts";

export const maxAssetBytes = 5 * 1024 * 1024;
const maxVaultBytes = 25 * 1024 * 1024;
const maxAssetCount = 50;

interface AssetMetadata {
  id: string;
  filename: string;
  sizeBytes: number;
  sha256: string;
  uploadedAt: string;
}

interface PrivateAsset {
  ownerId: string;
  metadata: AssetMetadata;
  content: Buffer;
}

export class VaultError extends Error {
  constructor(readonly code: "VALIDATION" | "TOO_LARGE" | "VAULT_FULL", message: string) {
    super(message);
    this.name = "VaultError";
  }
}

export function createDemoVault() {
  const assets = new Map<string, PrivateAsset>();
  let usedBytes = 0;

  return {
    save(actor: Actor, filename: string, content: Buffer): AssetMetadata {
      requireRole(actor, "creator");
      if (!filename.trim() || filename.length > 180 || /[\x00-\x1f\x7f/\\]/u.test(filename) ||
          filename === "." || filename === ".." || content.length === 0) {
        throw new VaultError("VALIDATION", "Provide a filename and a non-empty file.");
      }
      if (content.length > maxAssetBytes) {
        throw new VaultError("TOO_LARGE", "Files must be 5 MiB or smaller.");
      }
      if (assets.size >= maxAssetCount || usedBytes + content.length > maxVaultBytes) {
        throw new VaultError("VAULT_FULL", "The demo vault is full.");
      }
      const original = Buffer.from(content);
      const metadata = {
        id: randomUUID(),
        filename,
        sizeBytes: original.length,
        sha256: createHash("sha256").update(original).digest("hex"),
        uploadedAt: new Date().toISOString(),
      };
      assets.set(metadata.id, { ownerId: actor.userId, metadata, content: original });
      usedBytes += original.length;
      return { ...metadata };
    },

    exportForOwner(actor: Actor) {
      requireRole(actor, "creator");
      return {
        format: "rebook-vault-archive",
        version: 1,
        exportedAt: new Date().toISOString(),
        assets: [...assets.values()]
          .filter(({ ownerId }) => ownerId === actor.userId)
          .map(({ metadata, content }) => ({
            ...metadata,
            encoding: "base64",
            content: content.toString("base64"),
          })),
      };
    },

    findForOwner(actor: Actor, id: string) {
      requireRole(actor, "creator");
      const asset = assets.get(id);
      return asset?.ownerId === actor.userId ? asset : undefined;
    },
  };
}
