import { createHash, randomUUID } from "node:crypto";
import { type Actor, requireRole } from "../accounts/demo-accounts.ts";

export const maxAssetBytes = 5 * 1024 * 1024;
const maxVaultBytes = 25 * 1024 * 1024;
const maxAssetCount = 50;
const maxLabelLength = 120;
const maxLinkLength = 512;

/** Shown wherever a fingerprint is shown. */
export const integrityNotice =
  "The SHA-256 fingerprint shows whether a file has changed since upload. " +
  "It does not prove copyright ownership or authorship.";

export interface AssetDetails {
  project?: string;
  version?: string;
  publicationUrl?: string;
}

export interface AssetMetadata extends AssetDetails {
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

function cleanLabel(value: string | undefined, field: string): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;
  if (trimmed.length > maxLabelLength || /[\x00-\x1f\x7f]/u.test(trimmed)) {
    throw new VaultError("VALIDATION", `The ${field} must be ${maxLabelLength} characters or fewer.`);
  }
  return trimmed;
}

function cleanLink(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;
  let url: URL | undefined;
  try {
    url = new URL(trimmed);
  } catch {
    url = undefined;
  }
  if (!url || !["http:", "https:"].includes(url.protocol) || trimmed.length > maxLinkLength) {
    throw new VaultError("VALIDATION", "The publication link must be a full http(s) address.");
  }
  return url.href;
}

function copy(metadata: AssetMetadata): AssetMetadata {
  return { ...metadata };
}

export function createDemoVault() {
  const assets = new Map<string, PrivateAsset>();
  let usedBytes = 0;

  return {
    save(actor: Actor, filename: string, content: Buffer, details: AssetDetails = {}): AssetMetadata {
      requireRole(actor, "creator");
      const project = cleanLabel(details.project, "project");
      const version = cleanLabel(details.version, "version");
      const publicationUrl = cleanLink(details.publicationUrl);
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
      const metadata: AssetMetadata = {
        id: randomUUID(),
        filename,
        sizeBytes: original.length,
        sha256: createHash("sha256").update(original).digest("hex"),
        uploadedAt: new Date().toISOString(),
        ...(project && { project }),
        ...(version && { version }),
        ...(publicationUrl && { publicationUrl }),
      };
      assets.set(metadata.id, { ownerId: actor.userId, metadata, content: original });
      usedBytes += original.length;
      return copy(metadata);
    },

    /** The owner's assets, newest first. */
    listForOwner(actor: Actor): AssetMetadata[] {
      requireRole(actor, "creator");
      return [...assets.values()]
        .filter((asset) => asset.ownerId === actor.userId)
        .map((asset) => copy(asset.metadata))
        .reverse();
    },

    /** A portable archive: every asset's record plus its original bytes (base64). */
    exportForOwner(actor: Actor, now = new Date()) {
      requireRole(actor, "creator");
      const owned = [...assets.values()].filter((asset) => asset.ownerId === actor.userId);
      return {
        format: "rebook-vault-export/v1",
        exportedAt: now.toISOString(),
        ownerId: actor.userId,
        notice: integrityNotice,
        assets: owned.map((asset) => ({
          ...copy(asset.metadata),
          contentBase64: asset.content.toString("base64"),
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
