import { createHash, randomUUID } from "node:crypto";
import { type Db, openDb } from "../../adapters/db.ts";
import { type BlobStore, createMemoryStore } from "../../adapters/storage.ts";
import { type Actor, requireRole } from "../accounts/accounts.ts";

export const maxAssetBytes = 5 * 1024 * 1024;
/** Free-tier limits, per creator. */
export const maxVaultBytes = 50 * 1024 * 1024;
export const maxAssetCount = 100;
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
  bookingId?: string;
}

export interface StoredAsset {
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

function toMetadata(row: Record<string, unknown>): AssetMetadata {
  return {
    id: String(row.id),
    filename: String(row.filename),
    sizeBytes: Number(row.size_bytes),
    sha256: String(row.sha256),
    uploadedAt: String(row.uploaded_at),
    ...(row.project ? { project: String(row.project) } : {}),
    ...(row.version ? { version: String(row.version) } : {}),
    ...(row.publication_url ? { publicationUrl: String(row.publication_url) } : {}),
    ...(row.booking_id ? { bookingId: String(row.booking_id) } : {}),
  };
}

/** Recognises the image types the Creator Hub can show, from the file's first bytes. */
export function imageType(content: Buffer): string | undefined {
  if (content.length >= 8 && content.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (content.length >= 3 && content[0] === 0xff && content[1] === 0xd8 && content[2] === 0xff) return "image/jpeg";
  if (content.length >= 12 && content.toString("ascii", 0, 4) === "RIFF" && content.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  if (content.length >= 6 && /^GIF8[79]a$/.test(content.toString("ascii", 0, 6))) return "image/gif";
  return undefined;
}

/** The creator's private archive. Every read is scoped to the owner unless noted. */
export function createVault(db: Db, store: BlobStore) {
  function row(id: string) {
    return db.prepare("SELECT * FROM vault_assets WHERE id = ?").get(id);
  }

  function load(id: string): StoredAsset | undefined {
    const found = row(id);
    if (!found) return undefined;
    const content = store.get(`asset-${found.id}`);
    if (!content) return undefined;
    return { ownerId: String(found.owner_id), metadata: toMetadata(found), content };
  }

  return {
    save(actor: Actor, filename: string, content: Buffer, details: AssetDetails = {},
      options: { id?: string; bookingId?: string; now?: Date } = {}): AssetMetadata {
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
      const usage = db.prepare("SELECT COUNT(*) AS count, COALESCE(SUM(size_bytes), 0) AS bytes FROM vault_assets WHERE owner_id = ?")
        .get(actor.userId)!;
      if (Number(usage.count) >= maxAssetCount || Number(usage.bytes) + content.length > maxVaultBytes) {
        throw new VaultError("VAULT_FULL", "Your Vault is full (free tier: 100 files or 50 MiB).");
      }
      const original = Buffer.from(content);
      const metadata: AssetMetadata = {
        id: options.id ?? randomUUID(),
        filename,
        sizeBytes: original.length,
        sha256: createHash("sha256").update(original).digest("hex"),
        uploadedAt: (options.now ?? new Date()).toISOString(),
        ...(project && { project }),
        ...(version && { version }),
        ...(publicationUrl && { publicationUrl }),
        ...(options.bookingId && { bookingId: options.bookingId }),
      };
      store.put(`asset-${metadata.id}`, original);
      try {
        db.prepare(`INSERT INTO vault_assets (id, owner_id, filename, size_bytes, sha256, uploaded_at,
          project, version, publication_url, booking_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
          .run(metadata.id, actor.userId, metadata.filename, metadata.sizeBytes, metadata.sha256,
            metadata.uploadedAt, project ?? null, version ?? null, publicationUrl ?? null, options.bookingId ?? null);
      } catch (error) {
        store.delete(`asset-${metadata.id}`);
        throw error;
      }
      return { ...metadata };
    },

    /** The owner's assets, newest first. */
    listForOwner(actor: Actor): AssetMetadata[] {
      requireRole(actor, "creator");
      return db.prepare("SELECT * FROM vault_assets WHERE owner_id = ? ORDER BY rowid DESC")
        .all(actor.userId).map(toMetadata);
    },

    usage(actor: Actor) {
      requireRole(actor, "creator");
      const usage = db.prepare("SELECT COUNT(*) AS count, COALESCE(SUM(size_bytes), 0) AS bytes FROM vault_assets WHERE owner_id = ?")
        .get(actor.userId)!;
      return { count: Number(usage.count), bytes: Number(usage.bytes), maxCount: maxAssetCount, maxBytes: maxVaultBytes };
    },

    /** A portable archive: every asset's record plus its original bytes (base64). */
    exportForOwner(actor: Actor, now = new Date()) {
      requireRole(actor, "creator");
      const owned = db.prepare("SELECT id FROM vault_assets WHERE owner_id = ? ORDER BY rowid")
        .all(actor.userId).map((entry) => load(String(entry.id))).filter((asset) => asset !== undefined);
      return {
        format: "rebook-vault-export/v1",
        exportedAt: now.toISOString(),
        ownerId: actor.userId,
        notice: integrityNotice,
        assets: owned.map((asset) => ({
          ...asset.metadata,
          contentBase64: asset.content.toString("base64"),
        })),
      };
    },

    findForOwner(actor: Actor, id: string): StoredAsset | undefined {
      requireRole(actor, "creator");
      const asset = load(id);
      return asset?.ownerId === actor.userId ? asset : undefined;
    },

    /** Server-internal lookup. Callers must check access first (e.g. booking parties). */
    loadUnchecked(id: string): StoredAsset | undefined {
      return load(id);
    },

    /** Server-internal metadata lookup, without reading the bytes. Check access first. */
    metadataUnchecked(id: string): AssetMetadata | undefined {
      const found = row(id);
      return found ? toMetadata(found) : undefined;
    },
  };
}

export type Vault = ReturnType<typeof createVault>;

/** An isolated in-memory vault (tests and scripts). */
export function createDemoVault(): Vault {
  return createVault(openDb(":memory:"), createMemoryStore());
}
