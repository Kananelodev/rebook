import { demoAvatarUrl } from "../accounts/demo-avatars.ts";
/**
 * Creator Hub (D4): a professional profile that does not depend on any social
 * media account. Portfolio items come from the creator's Vault, but only after
 * explicit publication permission, and the public page serves a separate
 * published copy, never the Vault original.
 */
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import type { Db } from "../../adapters/db.ts";
import type { BlobStore } from "../../adapters/storage.ts";
import { type Actor, requireRole } from "../accounts/accounts.ts";
import { imageType, type Vault } from "../vault/vault.ts";
import { isCategory, isProvince } from "../marketplace/catalog.ts";
import { createReviews } from "../marketplace/reviews.ts";

type ErrorCode = "VALIDATION" | "NOT_FOUND" | "CONFLICT" | "FORBIDDEN";

export class HubError extends Error {
  readonly code: ErrorCode;

  constructor(code: ErrorCode, message: string) {
    super(message);
    this.name = "HubError";
    this.code = code;
  }
}

export interface ProfileLink {
  label: string;
  url: string;
}

export interface Profile {
  handle: string;
  displayName: string;
  discipline: string;
  location: string;
  bio: string;
  links: ProfileLink[];
  category: string;
  province: string;
  published: boolean;
  updatedAt: string;
}

export interface PortfolioItem {
  id: string;
  vaultAssetId: string;
  title: string;
  caption: string;
  published: boolean;
  permissionConfirmedAt?: string;
  createdAt: string;
}

export interface Service {
  id: string;
  title: string;
  description: string;
  priceCents: number;
  currency: string;
  deliverables: string;
  usageRights: string;
  turnaroundDays: number;
  category: string;
  published: boolean;
}

const reservedHandles = new Set(["app", "api", "admin", "signin", "signup", "creators", "c", "web", "assets", "rebook"]);
const handlePattern = /^[a-z0-9](?:[a-z0-9-]{1,30}[a-z0-9])$/;
const maxPriceCents = 10_000_000; // R100 000

function text(value: unknown, field: string, max: number, { required = false, multiline = false } = {}): string {
  const trimmed = typeof value === "string" ? value.trim() : "";
  if (required && !trimmed) throw new HubError("VALIDATION", `Enter ${field}.`);
  const controls = multiline ? /[\x00-\x09\x0b\x0c\x0e-\x1f\x7f]/u : /[\x00-\x1f\x7f]/u;
  if (trimmed.length > max || controls.test(trimmed)) {
    throw new HubError("VALIDATION", `Keep ${field} under ${max} characters.`);
  }
  return trimmed;
}

function links(value: unknown): ProfileLink[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 6) throw new HubError("VALIDATION", "Add up to 6 links.");
  return value.map((entry) => {
    const label = text(entry?.label, "a link label", 40, { required: true });
    let url: URL | undefined;
    try {
      url = new URL(String(entry?.url ?? "").trim());
    } catch {
      url = undefined;
    }
    if (!url || !["http:", "https:"].includes(url.protocol) || url.href.length > 300) {
      throw new HubError("VALIDATION", `The "${label}" link must be a full http(s) address.`);
    }
    return { label, url: url.href };
  });
}

function optionalCategory(value: unknown): string {
  if (value === undefined || value === null || value === "") return "";
  if (!isCategory(value)) throw new HubError("VALIDATION", "Choose a category from the list.");
  return value;
}

function optionalProvince(value: unknown): string {
  if (value === undefined || value === null || value === "") return "";
  if (!isProvince(value)) throw new HubError("VALIDATION", "Choose a province from the list.");
  return value;
}

function bool(value: unknown, field: string): boolean {
  if (typeof value !== "boolean") throw new HubError("VALIDATION", `Say whether ${field}.`);
  return value;
}

const toProfile = (row: Record<string, unknown>): Profile => ({
  handle: String(row.handle),
  displayName: String(row.display_name),
  discipline: String(row.discipline),
  location: String(row.location),
  bio: String(row.bio),
  links: JSON.parse(String(row.links)),
  category: String(row.category ?? ""),
  province: String(row.province ?? ""),
  published: row.published === 1,
  updatedAt: String(row.updated_at),
});

const toItem = (row: Record<string, unknown>): PortfolioItem => ({
  id: String(row.id),
  vaultAssetId: String(row.vault_asset_id),
  title: String(row.title),
  caption: String(row.caption),
  published: row.published === 1,
  ...(row.permission_confirmed_at ? { permissionConfirmedAt: String(row.permission_confirmed_at) } : {}),
  createdAt: String(row.created_at),
});

const toService = (row: Record<string, unknown>): Service => ({
  id: String(row.id),
  title: String(row.title),
  description: String(row.description),
  priceCents: Number(row.price_cents),
  currency: String(row.currency),
  deliverables: String(row.deliverables),
  usageRights: String(row.usage_rights),
  turnaroundDays: Number(row.turnaround_days),
  category: String(row.category ?? ""),
  published: row.published === 1,
});

const publishedKey = (itemId: string) => `published-${itemId}`;

/** A web-sized JPEG of an image: auto-rotated, at most 1600 px, with all camera metadata (EXIF, GPS) removed. */
export async function publicCopy(content: Buffer): Promise<Buffer> {
  try {
    return await sharp(content, { limitInputPixels: 40_000_000 })
      .rotate()
      .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 82, mozjpeg: true })
      .toBuffer();
  } catch {
    throw new HubError("VALIDATION", "We couldn't read that image. Try a PNG, JPEG or WebP file.");
  }
}
export const publicMediaUrl = (itemId: string) => `/api/public/media/${itemId}`;

export interface HubTrust {
  /** Marketplace gate: only ID-verified creators can offer services. */
  isIdVerified(userId: string): boolean;
}

/** Without a trust service (unit tests, scripts) every creator counts as verified. */
const openTrust: HubTrust = { isIdVerified: () => true };

export function createHub(db: Db, store: BlobStore, vault: Vault, trust: HubTrust = openTrust, { reviewEnabled = false, hideSamples = false } = {}) {
  // Outside demo mode the fictional seeded creators stay in the database but are never shown publicly.
  const notSample = (col: string) => hideSamples ? ` AND NOT EXISTS (SELECT 1 FROM users su WHERE su.id = ${col} AND su.is_demo = 1)` : "";
  const isIdVerified = (userId: string) => trust.isIdVerified(userId);
  const reviews = createReviews(db);
  /** Creator review (when enabled): a reviewer has approved this creator's work before anything goes public. */
  function requirePublishingReview(actor: Actor) {
    if (!reviewEnabled || db.prepare("SELECT is_demo FROM users WHERE id = ?").get(actor.userId)?.is_demo) return;
    if (!db.prepare("SELECT 1 FROM creator_reviews WHERE creator_id = ? AND status = 'approved'").get(actor.userId)) {
      throw new HubError("FORBIDDEN", "Complete creator review before publishing.");
    }
  }

  /** Services are bookable, so they need both: an ID-verified person and an approved creator review. */
  function requirePublishable(actor: Actor) {
    if (!isIdVerified(actor.userId)) {
      throw new HubError("VALIDATION", "Verify your ID before publishing services, so clients know who they're booking.");
    }
    requirePublishingReview(actor);
  }

  function profileRow(userId: string) {
    return db.prepare("SELECT * FROM creator_profiles WHERE user_id = ?").get(userId);
  }

  function requireProfile(actor: Actor) {
    requireRole(actor, "creator");
    const row = profileRow(actor.userId);
    if (!row) throw new HubError("VALIDATION", "Save your profile first.");
    return row;
  }

  function requireUnblockedAsset(actor: Actor, assetId: string) {
    const blocked = db.prepare(`SELECT 1 FROM portfolio_publication_blocks b
      JOIN vault_assets a ON a.owner_id = b.creator_id AND a.sha256 = b.sha256
      WHERE b.creator_id = ? AND a.id = ?`).get(actor.userId, assetId);
    if (blocked) throw new HubError("FORBIDDEN", "This work has been removed from public view by a Rebook reviewer.");
  }

  function ownedItem(actor: Actor, id: string) {
    requireRole(actor, "creator");
    const row = db.prepare("SELECT * FROM portfolio_items WHERE id = ? AND creator_id = ?").get(id, actor.userId);
    if (!row) throw new HubError("NOT_FOUND", "That portfolio item does not exist.");
    return row;
  }

  function ownedService(actor: Actor, id: string) {
    requireRole(actor, "creator");
    const row = db.prepare("SELECT * FROM services WHERE id = ? AND creator_id = ?").get(id, actor.userId);
    if (!row) throw new HubError("NOT_FOUND", "That service does not exist.");
    return row;
  }

  /**
   * Writes a separate public copy of the Vault original. The original is never served publicly.
   * The copy is re-encoded, which drops EXIF/GPS metadata from the creator's camera.
   */
  async function publishCopy(actor: Actor, itemId: string, vaultAssetId: string): Promise<void> {
    const asset = vault.findForOwner(actor, vaultAssetId);
    if (!asset) throw new HubError("NOT_FOUND", "That Vault file does not exist.");
    if (!imageType(asset.content)) throw new HubError("VALIDATION", "Portfolio items must be PNG, JPEG, WebP or GIF images.");
    store.put(publishedKey(itemId), await publicCopy(asset.content));
  }

  function serviceInput(input: Record<string, unknown>) {
    const priceCents = input.priceCents;
    if (!Number.isSafeInteger(priceCents) || (priceCents as number) <= 0 || (priceCents as number) > maxPriceCents) {
      throw new HubError("VALIDATION", "Enter a price between R0.01 and R100 000.");
    }
    const turnaroundDays = input.turnaroundDays ?? 7;
    if (!Number.isSafeInteger(turnaroundDays) || (turnaroundDays as number) < 1 || (turnaroundDays as number) > 90) {
      throw new HubError("VALIDATION", "Turnaround must be 1 to 90 days.");
    }
    return {
      title: text(input.title, "a service title", 80, { required: true }),
      description: text(input.description, "the description", 600, { multiline: true }),
      priceCents: priceCents as number,
      deliverables: text(input.deliverables, "the deliverables", 300, { required: true, multiline: true }),
      usageRights: text(input.usageRights, "the usage rights", 300, { required: true, multiline: true }),
      turnaroundDays: turnaroundDays as number,
      category: optionalCategory(input.category),
    };
  }

  return {
    /** Everything the creator needs to edit their Hub, including unpublished parts. */
    ownView(actor: Actor) {
      requireRole(actor, "creator");
      const row = profileRow(actor.userId);
      const items = db.prepare("SELECT * FROM portfolio_items WHERE creator_id = ? ORDER BY position, created_at")
        .all(actor.userId).map(toItem);
      const services = db.prepare("SELECT * FROM services WHERE creator_id = ? ORDER BY created_at")
        .all(actor.userId).map(toService);
      const profile = row ? toProfile(row) : null;
      const checklist = {
        profile: Boolean(profile?.discipline && profile.bio),
        portfolio: items.some((item) => item.published),
        service: services.some((service) => service.published),
        published: Boolean(profile?.published),
      };
      return { profile, items, services, checklist, avatarUrl: demoAvatarUrl(actor.userId) };
    },

    saveProfile(actor: Actor, input: Record<string, unknown>, now = new Date()): Profile {
      requireRole(actor, "creator");
      const handle = text(input.handle, "a profile link name", 32, { required: true }).toLowerCase();
      if (!handlePattern.test(handle) || reservedHandles.has(handle)) {
        throw new HubError("VALIDATION", "Use 3–32 lowercase letters, numbers or dashes for your link.");
      }
      const taken = db.prepare("SELECT user_id FROM creator_profiles WHERE handle = ?").get(handle);
      if (taken && taken.user_id !== actor.userId) {
        throw new HubError("CONFLICT", "That link name is taken. Try another.");
      }
      const values = {
        displayName: text(input.displayName, "your name", 80, { required: true }),
        discipline: text(input.discipline, "your discipline", 80),
        location: text(input.location, "your location", 80),
        bio: text(input.bio, "your bio", 1000, { multiline: true }),
        links: links(input.links),
        category: optionalCategory(input.category),
        province: optionalProvince(input.province),
      };
      db.prepare(`INSERT INTO creator_profiles (user_id, handle, display_name, discipline, location, bio, links, category,
        province, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id) DO UPDATE SET handle = excluded.handle, display_name = excluded.display_name,
          discipline = excluded.discipline, location = excluded.location, bio = excluded.bio,
          links = excluded.links, category = excluded.category, province = excluded.province, updated_at = excluded.updated_at`)
        .run(actor.userId, handle, values.displayName, values.discipline, values.location, values.bio,
          JSON.stringify(values.links), values.category, values.province, now.toISOString());
      return toProfile(profileRow(actor.userId)!);
    },

    setProfilePublished(actor: Actor, published: unknown, now = new Date()): Profile {
      const row = requireProfile(actor);
      const value = bool(published, "the profile is public");
      if (value) requirePublishingReview(actor);
      if (value && !String(row.discipline).trim()) {
        throw new HubError("VALIDATION", "Add your discipline before publishing.");
      }
      db.prepare("UPDATE creator_profiles SET published = ?, updated_at = ? WHERE user_id = ?")
        .run(value ? 1 : 0, now.toISOString(), actor.userId);
      return toProfile(profileRow(actor.userId)!);
    },

    /** Adds a Vault asset to the portfolio. Publishing needs explicit permission. */
    async addItem(actor: Actor, input: Record<string, unknown>, now = new Date()): Promise<PortfolioItem> {
      requireRole(actor, "creator");
      const vaultAssetId = text(input.vaultAssetId, "a Vault file", 64, { required: true });
      const title = text(input.title, "a title", 80, { required: true });
      const caption = text(input.caption, "the caption", 300, { multiline: true });
      const publish = input.permissionConfirmed === true;
      const asset = vault.findForOwner(actor, vaultAssetId);
      if (!asset) throw new HubError("NOT_FOUND", "That Vault file does not exist.");
      const contentType = imageType(asset.content);
      if (!contentType) throw new HubError("VALIDATION", "Portfolio items must be PNG, JPEG, WebP or GIF images.");
      const id = randomUUID();
      const position = Number(db.prepare("SELECT COUNT(*) AS n FROM portfolio_items WHERE creator_id = ?").get(actor.userId)!.n);
      if (publish) {
        requirePublishingReview(actor);
        requireUnblockedAsset(actor, vaultAssetId);
        await publishCopy(actor, id, vaultAssetId);
        requireUnblockedAsset(actor, vaultAssetId);
      }
      db.prepare(`INSERT INTO portfolio_items (id, creator_id, vault_asset_id, title, caption, content_type,
        published, permission_confirmed_at, position, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(id, actor.userId, vaultAssetId, title, caption, contentType, publish ? 1 : 0,
          publish ? now.toISOString() : null, position, now.toISOString());
      return toItem(ownedItem(actor, id));
    },

    updateItem(actor: Actor, id: string, input: Record<string, unknown>): PortfolioItem {
      ownedItem(actor, id);
      db.prepare("UPDATE portfolio_items SET title = ?, caption = ? WHERE id = ?")
        .run(text(input.title, "a title", 80, { required: true }),
          text(input.caption, "the caption", 300, { multiline: true }), id);
      return toItem(ownedItem(actor, id));
    },

    async publishItem(actor: Actor, id: string, permissionConfirmed: unknown, now = new Date()): Promise<PortfolioItem> {
      const row = ownedItem(actor, id);
      if (permissionConfirmed !== true) {
        throw new HubError("VALIDATION", "Confirm you have permission to publish this work.");
      }
      requirePublishingReview(actor);
      const assetId = String(row.vault_asset_id);
      requireUnblockedAsset(actor, assetId);
      await publishCopy(actor, id, assetId);
      requireUnblockedAsset(actor, assetId);
      db.prepare("UPDATE portfolio_items SET published = 1, permission_confirmed_at = ? WHERE id = ?")
        .run(now.toISOString(), id);
      return toItem(ownedItem(actor, id));
    },

    /** Removes the public copy. The Vault original is untouched. */
    unpublishItem(actor: Actor, id: string): PortfolioItem {
      ownedItem(actor, id);
      db.prepare("UPDATE portfolio_items SET published = 0 WHERE id = ?").run(id);
      store.delete(publishedKey(id));
      return toItem(ownedItem(actor, id));
    },

    deleteItem(actor: Actor, id: string): void {
      ownedItem(actor, id);
      db.prepare("DELETE FROM portfolio_items WHERE id = ?").run(id);
      store.delete(publishedKey(id));
    },

    /** The owner's preview image for an item (published or not). */
    ownItemMedia(actor: Actor, id: string) {
      const row = ownedItem(actor, id);
      const asset = vault.findForOwner(actor, String(row.vault_asset_id));
      return asset ? { content: asset.content, contentType: String(row.content_type) } : undefined;
    },

    addService(actor: Actor, input: Record<string, unknown>, now = new Date()): Service {
      requireRole(actor, "creator");
      const values = serviceInput(input);
      const id = randomUUID();
      const published = input.published === true;
      if (published) requirePublishable(actor);
      db.prepare(`INSERT INTO services (id, creator_id, title, description, price_cents, currency, deliverables,
        usage_rights, turnaround_days, category, published, created_at) VALUES (?, ?, ?, ?, ?, 'ZAR', ?, ?, ?, ?, ?, ?)`)
        .run(id, actor.userId, values.title, values.description, values.priceCents, values.deliverables,
          values.usageRights, values.turnaroundDays, values.category, published ? 1 : 0, now.toISOString());
      return toService(ownedService(actor, id));
    },

    updateService(actor: Actor, id: string, input: Record<string, unknown>): Service {
      ownedService(actor, id);
      const values = serviceInput(input);
      db.prepare(`UPDATE services SET title = ?, description = ?, price_cents = ?, deliverables = ?,
        usage_rights = ?, turnaround_days = ?, category = ? WHERE id = ?`)
        .run(values.title, values.description, values.priceCents, values.deliverables,
          values.usageRights, values.turnaroundDays, values.category, id);
      return toService(ownedService(actor, id));
    },

    setServicePublished(actor: Actor, id: string, published: unknown): Service {
      ownedService(actor, id);
      const value = bool(published, "the service is public");
      if (value) requirePublishable(actor);
      db.prepare("UPDATE services SET published = ? WHERE id = ?").run(value ? 1 : 0, id);
      return toService(ownedService(actor, id));
    },

    deleteService(actor: Actor, id: string): void {
      ownedService(actor, id);
      db.prepare("DELETE FROM services WHERE id = ?").run(id);
    },

    /**
     * The public page. Only published profile, items and services; no Vault ids,
     * fingerprints, follower counts or unpublished work.
     */
    publicProfile(handle: string) {
      const row = db.prepare(`SELECT * FROM creator_profiles p WHERE handle = ? AND published = 1${notSample("p.user_id")}`).get(handle);
      if (!row) throw new HubError("NOT_FOUND", "That creator page does not exist or is not public.");
      const profile = toProfile(row);
      const items = db.prepare(`SELECT id, title, caption FROM portfolio_items
        WHERE creator_id = ? AND published = 1 ORDER BY position, created_at`).all(row.user_id)
        .map((item) => ({
          id: String(item.id), title: String(item.title), caption: String(item.caption),
          mediaUrl: publicMediaUrl(String(item.id)),
        }));
      const services = db.prepare("SELECT * FROM services WHERE creator_id = ? AND published = 1 ORDER BY price_cents")
        .all(row.user_id).map(toService).map(({ published: _published, ...service }) => service);
      const completedJobs = Number(db.prepare("SELECT COUNT(*) AS n FROM bookings WHERE creator_id = ? AND status = 'approved'")
        .get(row.user_id)!.n);
      return {
        handle: profile.handle,
        avatarUrl: demoAvatarUrl(String(row.user_id)),
        // Fictional seeded creators are labelled as samples on their public page.
        sample: Boolean(db.prepare("SELECT is_demo FROM users WHERE id = ?").get(row.user_id)?.is_demo),
        idVerified: isIdVerified(String(row.user_id)),
        displayName: profile.displayName,
        discipline: profile.discipline,
        location: profile.location,
        category: profile.category,
        province: profile.province,
        bio: profile.bio,
        links: profile.links,
        completedJobs,
        reviews: reviews.summary(String(row.user_id)),
        // Academy badges: courses passed (practical task approved by the instructor).
        badges: db.prepare(`SELECT c.id, c.title, u.display_name AS instructor_name, s.reviewed_at FROM submissions s
          JOIN courses c ON c.id = s.course_id JOIN users u ON u.id = c.instructor_id
          WHERE s.learner_id = ? AND s.status = 'passed' AND c.status = 'published' ORDER BY s.reviewed_at DESC`)
          .all(String(row.user_id)).map((badge) => ({
            courseId: String(badge.id), title: String(badge.title), instructorName: String(badge.instructor_name), earnedAt: String(badge.reviewed_at),
          })),
        items,
        services,
      };
    },

    /** Published copy bytes, only while both the item and the profile are public. */
    publicMedia(itemId: string) {
      const row = db.prepare(`SELECT i.content_type FROM portfolio_items i
        JOIN creator_profiles p ON p.user_id = i.creator_id
        WHERE i.id = ? AND i.published = 1 AND p.published = 1`).get(itemId);
      const content = row ? store.get(publishedKey(itemId)) : undefined;
      return row && content ? { content, contentType: "image/jpeg" } : undefined;
    },

    /**
     * Directory cards for public Creator Hubs, with marketplace filters:
     * text, category (profile or any service), province, verified only and a
     * price ceiling; sorted by rating, completed jobs, price or newest.
     */
    listPublic(filters: string | Record<string, unknown> = {}) {
      const f = typeof filters === "string" ? { q: filters } : filters;
      const term = `%${String(f.q ?? "").trim().toLowerCase().replace(/[%_]/g, "")}%`;
      const rows = db.prepare(`SELECT p.user_id, p.handle, p.display_name, p.discipline, p.location, p.category, p.province,
          p.updated_at,
          (SELECT MIN(price_cents) FROM services s WHERE s.creator_id = p.user_id AND s.published = 1) AS from_cents,
          (SELECT group_concat(DISTINCT s.category) FROM services s WHERE s.creator_id = p.user_id AND s.published = 1) AS service_categories,
          (SELECT id FROM portfolio_items i WHERE i.creator_id = p.user_id AND i.published = 1
            ORDER BY position, created_at LIMIT 1) AS cover_id,
          (SELECT COUNT(*) FROM bookings k WHERE k.creator_id = p.user_id AND k.status = 'approved') AS completed_jobs,
          (SELECT AVG(rating) FROM reviews r WHERE r.creator_id = p.user_id) AS rating,
          (SELECT COUNT(*) FROM reviews r WHERE r.creator_id = p.user_id) AS review_count,
          (SELECT COUNT(*) FROM submissions a JOIN courses c ON c.id = a.course_id
            WHERE a.learner_id = p.user_id AND a.status = 'passed' AND c.status = 'published') AS academy_badges
        FROM creator_profiles p WHERE p.published = 1
          AND (lower(p.display_name) LIKE ? OR lower(p.discipline) LIKE ? OR lower(p.location) LIKE ?)${notSample("p.user_id")}
        LIMIT 500`).all(term, term, term);
      let cards = rows.map((row) => ({
        handle: String(row.handle),
        avatarUrl: demoAvatarUrl(String(row.user_id)),
        idVerified: isIdVerified(String(row.user_id)),
        displayName: String(row.display_name),
        discipline: String(row.discipline),
        location: String(row.location),
        category: String(row.category ?? ""),
        categories: [...new Set([String(row.category ?? ""), ...String(row.service_categories ?? "").split(",")].filter(Boolean))],
        province: String(row.province ?? ""),
        fromPriceCents: row.from_cents === null ? null : Number(row.from_cents),
        coverUrl: row.cover_id ? publicMediaUrl(String(row.cover_id)) : null,
        completedJobs: Number(row.completed_jobs),
        rating: row.rating === null ? null : Math.round(Number(row.rating) * 10) / 10,
        reviewCount: Number(row.review_count),
        academyBadges: Number(row.academy_badges),
        updatedAt: String(row.updated_at),
      }));
      type Card = (typeof cards)[number];
      if (isCategory(f.category)) cards = cards.filter((card) => card.categories.includes(f.category as string));
      if (isProvince(f.province)) cards = cards.filter((card) => card.province === f.province);
      if (f.verified === true || f.verified === "1" || f.verified === "true") cards = cards.filter((card) => card.idVerified);
      if (f.academy === "1" || f.academy === true) cards = cards.filter((card) => card.academyBadges > 0);
      const maxPrice = Number(f.maxPriceCents);
      if (Number.isFinite(maxPrice) && maxPrice > 0) {
        cards = cards.filter((card) => card.fromPriceCents !== null && card.fromPriceCents <= maxPrice);
      }
      const byRating = (a: Card, b: Card) => (b.rating ?? 0) - (a.rating ?? 0) || b.reviewCount - a.reviewCount || b.completedJobs - a.completedJobs;
      const byNewest = (a: Card, b: Card) => b.updatedAt.localeCompare(a.updatedAt);
      const sorters: Record<string, (a: Card, b: Card) => number> = {
        rating: byRating,
        jobs: (a, b) => b.completedJobs - a.completedJobs || byRating(a, b),
        price: (a, b) => (a.fromPriceCents ?? Infinity) - (b.fromPriceCents ?? Infinity),
        newest: byNewest,
      };
      // Default: trusted first (verified, then track record), so visitors meet proven creators first.
      const trusted = (a: Card, b: Card) => Number(b.idVerified) - Number(a.idVerified) || byRating(a, b) || byNewest(a, b);
      const sort = sorters[String(f.sort)] ?? trusted;
      return cards.sort(sort).slice(0, 100).map(({ updatedAt: _updatedAt, ...card }) => card);
    },

    /** The bookable offer behind a public service (server-trusted price and terms). */
    publishedService(handle: string, serviceId: string) {
      const row = db.prepare(`SELECT s.*, p.user_id AS owner FROM services s
        JOIN creator_profiles p ON p.user_id = s.creator_id
        WHERE p.handle = ? AND p.published = 1 AND s.id = ? AND s.published = 1${notSample("p.user_id")}`).get(handle, serviceId);
      if (!row) throw new HubError("NOT_FOUND", "That service is not available.");
      return { creatorId: String(row.owner), service: toService(row) };
    },

    handleFor(userId: string): string | undefined {
      const row = db.prepare("SELECT handle FROM creator_profiles WHERE user_id = ?").get(userId);
      return row ? String(row.handle) : undefined;
    },
  };
}

export type Hub = ReturnType<typeof createHub>;
