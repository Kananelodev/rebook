import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  AccountError, createDemoAccounts, requireBusinessRole, requireRole,
} from "../domains/accounts/demo-accounts.ts";
import {
  BookingError, requestBooking, requestClientBooking, isBuyerOf, acceptBooking, approveShootPlan,
  approveWorkForDelivery, deliver, approve, requestChanges, viewTerms,
} from "../domains/marketplace/booking.ts";
import { creatorEarnings, earningsCsv, simulatedSettlement } from "../domains/payments/settlement.mjs";
import { createPortfolios, PortfolioError } from "../domains/creators/portfolio.mjs";
import { configuredStudioGenerator } from "../adapters/studio-ai.mjs";
import { createStudio, StudioError } from "../domains/studio/drafts.mjs";
import { DemoRedemptions, RedemptionError } from "../domains/campaigns/redemption.ts";

import { createDemoVault, integrityNotice, maxAssetBytes, VaultError } from "../domains/vault/vault.ts";

const webRoot = fileURLToPath(new URL("../../web/", import.meta.url));
const pages = new Map([
  ["/", "routes/index.html"],
  ["/vault", "routes/vault.html"],
]);
const staticTypes = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
};
const pageHeaders = {
  "content-security-policy":
    "default-src 'self'; img-src 'self' blob: data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
};

/** Serves the plain HTML/JS/CSS front end from web/ (GET only, allow-listed types). */
async function serveWeb(path) {
  const relative = pages.get(path) ?? (path.startsWith("/web/") ? decodeURIComponent(path.slice(5)) : undefined);
  if (relative === undefined) return undefined;
  const type = staticTypes[extname(relative)];
  const file = resolve(webRoot, relative);
  if (!type || !file.startsWith(webRoot.endsWith(sep) ? webRoot : webRoot + sep)) return undefined;
  try {
    return [200, await readFile(file), { "content-type": type, ...pageHeaders }];
  } catch {
    return undefined;
  }
}

function attachmentName(filename) {
  return encodeURIComponent(filename).replace(/[!'()*]/g,
    (character) => "%" + character.charCodeAt(0).toString(16).toUpperCase());
}

const businessId = "demo-dlamini-car-wash";
const brief = { id: "car-wash-brief", businessId, status: "approved" };
const offer = {
  id: "car-wash-photos", creatorId: "demo-thando", feeCents: 50000,
  currency: "ZAR", scope: "Car-wash photos", usageRights: "Car-wash website and social pages",
};

const bookingActions = new Map([
  ["accept", (booking, actor) => acceptBooking(booking, actor)],
  ["approve-plan", (booking, actor) => approveShootPlan(booking, actor)],
  ["review-work", (booking, actor, body) => approveWorkForDelivery(booking, body.fileRef, actor)],
  ["deliver", (booking, actor, body) => deliver(booking, { id: randomUUID(), fileRef: body.fileRef }, actor)],
  ["request-changes", (booking, actor, body) => requestChanges(booking, body.note, actor)],
  ["approve", (booking, actor) => approve(booking, actor)],
]);
const errorStatus = {
  UNAUTHENTICATED: 401, FORBIDDEN: 403, NOT_FOUND: 404, INVALID_TRANSITION: 409, TERMS_LOCKED: 409,
  TOO_LARGE: 413, VAULT_FULL: 507, CONFLICT: 409, EXPIRED: 410, INACTIVE: 409, INVALID_TOKEN: 422, VALIDATION: 422,
};

async function readBody(request, limit, tooLarge) {
  const chunks = [];
  let bytes = 0;
  for await (const chunk of request) {
    bytes += chunk.length;
    if (bytes <= limit) chunks.push(chunk);
  }
  if (bytes > limit) throw tooLarge;
  return Buffer.concat(chunks);
}

async function readFields(request, required) {
  const raw = await readBody(request, 4096, new BookingError("VALIDATION", "Request body is too large."));
  let body;
  try {
    body = JSON.parse(raw.toString());
  } catch {
    throw new BookingError("VALIDATION", "Send a JSON request body.");
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new BookingError("VALIDATION", "Send a JSON object.");
  }
  for (const [field, type] of Object.entries(required)) {
    if (typeof body[field] !== type ||
        (type === "string" && (!body[field].trim() || body[field].length > 512))) {
      throw new BookingError("VALIDATION", `Invalid ${field}.`);
    }
  }
  return body;
}

export function createDemoServer({ studioGenerator = configuredStudioGenerator() } = {}) {
  const accounts = createDemoAccounts("demo");
  const studio = createStudio({ generate: studioGenerator, businessId });
  const vault = createDemoVault();
  const portfolios = createPortfolios({
    vault,
    displayNameFor: (userId) => accounts.listProfiles().find((profile) => profile.userId === userId).displayName,
  });
  const redemptions = new DemoRedemptions();
  const bookings = new Map();
  const campaigns = new Map();
  const purchases = new Map();

  async function route(request) {
    const url = new URL(request.url, "http://localhost");
    const path = url.pathname;
    const method = request.method;
    const authorization = request.headers.authorization;
    const actor = () => accounts.authenticate(authorization);
    if (method === "GET" && !path.startsWith("/demo/")) {
      try {
        const page = await serveWeb(path);
        if (page) return page;
      } catch {
        // Malformed escapes in the path fall through to 404.
      }
      return [404, { code: "NOT_FOUND" }];
    }
    if (method === "GET" && path === "/demo/profiles") return [200, accounts.listProfiles()];
    if (method === "POST" && path === "/demo/sessions") {
      return [201, accounts.signIn((await readFields(request, { userId: "string" })).userId)];
    }
    if (method === "DELETE" && path === "/demo/sessions") {
      accounts.signOut(authorization);
      return [204];
    }

    if (method === "POST" && path === "/demo/vault/assets") {
      const signedIn = actor();
      requireRole(signedIn, "creator");
      if (request.headers["content-type"] !== "application/octet-stream") {
        throw new VaultError("VALIDATION", "Send the original bytes as application/octet-stream.");
      }
      const content = await readBody(request, maxAssetBytes,
        new VaultError("TOO_LARGE", "Files must be 5 MiB or smaller."));
      const details = {
        project: url.searchParams.get("project") ?? undefined,
        version: url.searchParams.get("version") ?? undefined,
        publicationUrl: url.searchParams.get("publicationUrl") ?? undefined,
      };
      return [201, vault.save(signedIn, url.searchParams.get("filename") ?? "", content, details)];
    }

    if (method === "GET" && path === "/demo/vault/assets") {
      return [200, { notice: integrityNotice, assets: vault.listForOwner(actor()) }];
    }

    if (method === "GET" && path === "/demo/vault/export") {
      const archive = vault.exportForOwner(actor());
      const day = archive.exportedAt.slice(0, 10);
      return [200, Buffer.from(JSON.stringify(archive, null, 2)), {
        "content-type": "application/json; charset=utf-8",
        "content-disposition": `attachment; filename*=UTF-8''${attachmentName(`rebook-vault-${day}.json`)}`,
      }];
    }

    const assetPath = /^\/demo\/vault\/assets\/([^/]+)(\/download)?$/.exec(path);
    if (method === "GET" && assetPath) {
      const asset = vault.findForOwner(actor(), assetPath[1]);
      if (!asset) return [404, { code: "NOT_FOUND" }];
      if (!assetPath[2]) return [200, asset.metadata];
      const name = attachmentName(asset.metadata.filename);
      return [200, asset.content, {
        "content-type": "application/octet-stream",
        "content-disposition": `attachment; filename*=UTF-8''${name}`,
        "x-content-type-options": "nosniff",
      }];
    }

    if (method === "GET" && ["/demo/earnings", "/demo/earnings.csv"].includes(path)) {
      const signedIn = actor();
      requireRole(signedIn, "creator");
      const earnings = creatorEarnings(bookings.values(), signedIn.userId, purchases);
      if (path.endsWith(".csv")) {
        return [200, Buffer.from(earningsCsv(earnings)), {
          "content-type": "text/csv; charset=utf-8",
          "content-disposition": 'attachment; filename="rebook-simulated-earnings.csv"',
        }];
      }
      return [200, earnings];
    }

    if (path === "/demo/portfolio") {
      const signedIn = actor();
      if (method === "GET") return [200, portfolios.getOwn(signedIn)];
      if (method === "DELETE") {
        portfolios.unpublish(signedIn);
        return [204];
      }
      if (method === "POST" || method === "PUT") {
        requireRole(signedIn, "creator");
        const input = await readFields(request, {
          headline: "string", location: "string", title: "string", description: "string",
          service: "string", priceRand: "number", assetId: "string", publishPermission: "boolean",
        });
        const result = method === "POST"
          ? await portfolios.preview(signedIn, input)
          : await portfolios.publish(signedIn, input);
        return [200, result];
      }
    }

    const creatorPath = /^\/demo\/creators\/([a-z0-9-]+)(\/sample\.jpg)?$/.exec(path);
    if (method === "GET" && creatorPath) {
      const record = portfolios.getPublic(creatorPath[1]);
      if (!record) return [404, { code: "NOT_FOUND" }];
      if (!creatorPath[2]) return [200, record.profile];
      return [200, record.image, {
        "content-type": "image/jpeg",
        "x-content-type-options": "nosniff",
      }];
    }

    if (method === "POST" && path === "/demo/studio/drafts") {
      const signedIn = actor();
      const input = await readFields(request, {
        kind: "string", goal: "string", equipment: "string", platforms: "string", budgetCents: "number",
      });
      return [201, await studio.draft(signedIn, input)];
    }
    const studioPath = /^\/demo\/studio\/drafts\/([^/]+)(\/approve)?$/.exec(path);
    if (studioPath) {
      const signedIn = actor();
      const [, id, approval] = studioPath;
      if (method === "GET" && !approval) return [200, studio.get(signedIn, id)];
      if (method === "PUT" && !approval) {
        const { content } = await readFields(request, { content: "object" });
        return [200, studio.edit(signedIn, id, content)];
      }
      if (method === "POST" && approval) return [200, studio.approve(signedIn, id)];
    }

    if (method === "POST" && path === "/demo/client/bookings") {
      const signedIn = actor();
      requireRole(signedIn, "client");
      const { creatorSlug, deadline, usageRights } = await readFields(request, {
        creatorSlug: "string", deadline: "string", usageRights: "string",
      });
      const published = portfolios.getPublic(creatorSlug);
      if (!published) return [404, { code: "NOT_FOUND" }];
      const booking = requestClientBooking({
        id: randomUUID(), deadline,
        offer: {
          id: `portfolio-service-${published.creatorId}`,
          creatorId: published.creatorId,
          feeCents: published.profile.priceRand * 100,
          currency: "ZAR",
          scope: published.profile.service,
          usageRights: usageRights.trim(),
        },
      }, signedIn);
      bookings.set(booking.id, booking);
      return [201, booking];
    }

    if (method === "POST" && path === "/demo/bookings") {
      const signedIn = actor();
      const { deadline, briefId } = await readFields(request, { deadline: "string" });
      if (briefId !== undefined && (typeof briefId !== "string" || !briefId.trim())) {
        throw new BookingError("VALIDATION", "Provide a valid brief ID.");
      }
      const approvedBrief = briefId === undefined ? brief : studio.bookingBrief(signedIn, briefId);
      const booking = requestBooking({
        id: randomUUID(), offer, brief: approvedBrief, deadline, mentorId: "demo-naledi",
      }, signedIn);
      bookings.set(booking.id, booking);
      return [201, booking];
    }
    const bookingPath = /^\/demo\/bookings\/([^/]+)(?:\/([^/]+))?$/.exec(path);
    if (bookingPath) {
      const signedIn = actor();
      const [, id, action] = bookingPath;
      if (!bookings.has(id)) return [404, { code: "NOT_FOUND" }];
      if (method === "GET" && !action) return [200, viewTerms(bookings.get(id), signedIn)];
      if (method === "GET" && action === "settlement") {
        const booking = bookings.get(id);
        if (!isBuyerOf(signedIn, booking)) {
          throw new BookingError("FORBIDDEN", "Only the booking buyer can view its settlement.");
        }
        const settlement = simulatedSettlement(booking, purchases.get(id)?.values());
        if (!settlement) {
          throw new BookingError("INVALID_TRANSITION", "Settlement is available after approval.");
        }
        return [200, {
          status: settlement.status,
          currency: settlement.currency,
          agreedFeeCents: settlement.agreedFeeCents,
          simulatedChargeCents: settlement.businessChargeCents,
          ...(campaigns.has(id) ? { bonusSpendCents: settlement.bonusSpendCents } : {}),
        }];
      }
      if (method === "POST" && bookingActions.has(action)) {
        const fields = action === "deliver" || action === "review-work" ? { fileRef: "string" }
          : action === "request-changes" ? { note: "string" } : null;
        const body = fields ? await readFields(request, fields) : undefined;
        const updated = bookingActions.get(action)(bookings.get(id), signedIn, body);
        bookings.set(id, updated);
        return [200, updated];
      }
      if (method === "POST" && action === "campaign") {
        const booking = bookings.get(id);
        if (booking.businessId === null) {
          throw new BookingError("FORBIDDEN", "Campaigns require a business booking.");
        }
        requireBusinessRole(signedIn, booking.businessId, "manager");
        if (booking.status !== "approved") {
          throw new BookingError("INVALID_TRANSITION", "The business must approve the booking first.");
        }
        const requestedLane = url.searchParams.get("lane");
        if (requestedLane !== null && requestedLane !== "production" && requestedLane !== "influencer") {
          throw new BookingError("VALIDATION", "Choose production or influencer for the campaign lane.");
        }
        const existingCampaign = campaigns.get(id);
        if (existingCampaign) {
          if (requestedLane !== null && requestedLane !== existingCampaign.lane) {
            throw new BookingError("INVALID_TRANSITION", "The active campaign lane cannot be changed.");
          }
          return [200, existingCampaign];
        }
        const lane = requestedLane ?? "production";
        const now = Date.now();
        const campaign = {
          id, bookingId: id, businessId: booking.businessId, lane,
          startsAt: now, endsAt: now + 60 * 60 * 1000,
          bonusCents: lane === "influencer" ? 2000 : 0,
          bonusCapCents: lane === "influencer" ? 20000 : 0,
        };
        redemptions.registerCampaign(campaign);
        campaigns.set(id, campaign);
        purchases.set(id, new Map());
        return [201, campaign];
      }
    }

    const campaignPath = /^\/demo\/campaigns\/([^/]+)\/(tokens|shown|confirm|results)$/.exec(path);
    if (campaignPath) {
      const [, id, action] = campaignPath;
      if (method === "POST" && action === "tokens") return [201, redemptions.issueToken(id)];
      if (method === "POST" && action === "shown") {
        const { token } = await readFields(request, { token: "string" });
        redemptions.markShown(id, token);
        return [204];
      }
      if (method === "POST" && action === "confirm") {
        const signedIn = actor();
        const { token, saleCents } = await readFields(request, { token: "string", saleCents: "number" });
        const result = redemptions.confirm({ campaignId: id, token, saleCents }, signedIn);
        purchases.get(id).set(result.id, result);
        return [200, result];
      }
      if (method === "GET" && action === "results") {
        const signedIn = actor();
        if (!campaigns.has(id)) return [404, { code: "NOT_FOUND" }];
        requireBusinessRole(signedIn, campaigns.get(id).businessId, "manager");
        const confirmed = [...purchases.get(id).values()];
        const booking = bookings.get(id);
        const settlement = simulatedSettlement(booking, purchases.get(id)?.values());
        return [200, {
          confirmedCount: confirmed.length,
          bonusSpendCents: settlement.bonusSpendCents,
          attributedSalesCents: confirmed.reduce((sum, purchase) => sum + purchase.saleCents, 0),
          unconfirmedShownCount: redemptions.countUnconfirmedShown(id),
          redemptions: confirmed,
          settlement: {
            status: settlement.status,
            currency: settlement.currency,
            businessChargeCents: settlement.businessChargeCents,
            creatorPoolCents: settlement.creatorPoolCents,
            creatorNetCents: settlement.creatorNetCents,
            mentorShareCents: settlement.mentorShareCents,
            platformFeeCents: settlement.platformFeeCents,
          },
        }];
      }
    }
    return [404, { code: "NOT_FOUND" }];
  }

  return createServer(async (request, response) => {
    try {
      const [status, body, headers] = await route(request);
      response.writeHead(status, { "content-type": "application/json", "cache-control": "no-store", ...headers });
      response.end(Buffer.isBuffer(body) ? body : JSON.stringify(body));
    } catch (error) {
      const known = error instanceof AccountError || error instanceof BookingError || error instanceof RedemptionError || error instanceof VaultError || error instanceof StudioError || error instanceof PortfolioError;
      if (!known) console.error(error);
      response.writeHead(known ? errorStatus[error.code] : 500, {
        "content-type": "application/json", "cache-control": "no-store",
      });
      response.end(JSON.stringify(known
        ? { code: error.code, message: error.message }
        : { code: "INTERNAL_ERROR" }));
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  createDemoServer().listen(3000, "127.0.0.1", () => {
    console.log("Rebook demo listening on http://127.0.0.1:3000 (open it in a browser)");
  });
}
