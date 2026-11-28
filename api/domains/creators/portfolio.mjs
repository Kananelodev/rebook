import sharp from "sharp";
import { requireRole } from "../accounts/demo-accounts.ts";

const limits = { headline: 80, location: 80, title: 100, description: 350, service: 100 };

export class PortfolioError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export function createPortfolios({ vault, displayNameFor }) {
  const published = new Map();
  const byCreator = new Map();

  async function prepare(actor, input) {
    requireRole(actor, "creator");
    if (input.publishPermission !== true) {
      throw new PortfolioError("VALIDATION", "Confirm permission to publish an image copy.");
    }
    const { assetId, priceRand } = input;
    if (!Number.isSafeInteger(priceRand) || priceRand < 1 || priceRand > 100000) {
      throw new PortfolioError("VALIDATION", "Enter a service price from R1 to R100,000 in whole rand.");
    }
    const asset = vault.findForOwner(actor, assetId);
    if (!asset) throw new PortfolioError("NOT_FOUND", "Vault asset not found.");

    const fields = Object.fromEntries(Object.entries(limits).map(([field, limit]) => {
      const value = typeof input[field] === "string" ? input[field].trim() : "";
      if (!value || value.length > limit) {
        throw new PortfolioError("VALIDATION", `Enter up to ${limit} characters for ${field}.`);
      }
      return [field, value];
    }));
    const slug = actor.userId.replace(/^demo-/, "");
    let image;
    try {
      const source = sharp(asset.content, { limitInputPixels: 16_000_000 });
      const { format } = await source.metadata();
      if (!["jpeg", "png", "webp"].includes(format)) throw new Error("Unsupported format");
      image = await source.rotate().resize({ width: 480, height: 480, fit: "inside" })
        .flatten({ background: "#ffffff" }).jpeg({ quality: 72 }).toBuffer();
    } catch {
      throw new PortfolioError("VALIDATION", "Choose a valid JPEG, PNG or WebP image from your Vault.");
    }
    const profile = {
      slug,
      displayName: displayNameFor(actor.userId),
      ...fields,
      priceRand,
      imageUrl: `/demo/creators/${slug}/sample.jpg`,
    };
    return { profile, image };
  }

  return {
    getOwn(actor) {
      requireRole(actor, "creator");
      const slug = byCreator.get(actor.userId);
      const record = published.get(slug);
      return record ? { ...record.profile, assetId: record.assetId } : null;
    },

    async preview(actor, input) {
      const { profile, image } = await prepare(actor, input);
      return {
        ...profile,
        imageUrl: `data:image/jpeg;base64,${image.toString("base64")}`,
      };
    },

    async publish(actor, input) {
      const record = await prepare(actor, input);
      const { slug } = record.profile;
      byCreator.set(actor.userId, slug);
      published.set(slug, { ...record, creatorId: actor.userId, assetId: input.assetId });
      return { ...record.profile };
    },

    unpublish(actor) {
      requireRole(actor, "creator");
      published.delete(byCreator.get(actor.userId));
      byCreator.delete(actor.userId);
    },

    getPublic(slug) {
      return published.get(slug);
    },
  };
}
