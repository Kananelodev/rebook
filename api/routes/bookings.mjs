import { randomUUID } from "node:crypto";
import { download, HttpError, image, notFound, readBody, readJson } from "../http.mjs";
import { managedBusinessId, requireBusinessRole, requireRole } from "../domains/accounts/accounts.ts";
import {
  acceptBooking, approve, BookingError, deliver, isParty, isRequester, requestBooking, requestChanges, viewTerms,
} from "../domains/marketplace/booking.ts";
import { creatorEarnings, earningsCsv, requesterPayments, simulatedSettlement } from "../domains/payments/settlement.mjs";
import { imageType, maxAssetBytes, VaultError } from "../domains/vault/vault.ts";

export function bookingRoutes(router, { accounts, vault, hub, studio, bookings, campaigns, trust, reviews }) {
  function load(ctx) {
    const booking = bookings.get(ctx.params.id);
    if (!booking) throw notFound("That booking does not exist.");
    return booking;
  }

  /** One booking as its parties see it: the same terms for both, plus what each side can do next. */
  function describe(booking, actor) {
    const terms = viewTerms(booking, actor);
    const asCreator = actor.userId === booking.creatorId;
    const names = accounts.displayNames([booking.creatorId, ...booking.history.map((entry) => entry.by),
      ...(booking.clientId ? [booking.clientId] : [])]);
    const settlement = simulatedSettlement(booking, campaigns.purchases.get(booking.id)?.values());
    const brief = booking.briefId ? safeBrief(actor, booking.briefId) : undefined;
    return {
      id: booking.id,
      status: booking.status,
      locked: terms.locked,
      terms: booking.terms,
      requirements: booking.requirements ?? "",
      payment: booking.payment ?? null,
      brief: brief ?? null,
      viewerRole: asCreator ? "creator" : "requester",
      creator: {
        userId: booking.creatorId,
        name: names.get(booking.creatorId) ?? "Creator",
        handle: hub.handleFor(booking.creatorId) ?? null,
      },
      requester: booking.businessId
        ? { kind: "business", name: accounts.businessName(booking.businessId) ?? "Business" }
        : { kind: "client", name: names.get(booking.clientId) ?? "Client" },
      mentorId: booking.mentorship?.mentorId ?? null,
      // Trust signals both sides see before committing.
      trust: {
        creatorIdVerified: trust.isIdVerified(booking.creatorId),
        requester: booking.businessId
          ? { kind: "business", verified: trust.isBusinessVerified(booking.businessId) }
          : { kind: "client", verified: trust.isIdVerified(booking.clientId) },
      },
      review: reviews.forBooking(booking.id),
      history: booking.history.map((entry) => ({ ...entry, byName: names.get(entry.by) ?? "Someone" })),
      deliverables: booking.deliverables.map((deliverable) => {
        const metadata = vault.metadataUnchecked(deliverable.fileRef);
        return {
          id: deliverable.id,
          note: deliverable.note ?? "",
          submittedAt: deliverable.submittedAt,
          filename: metadata?.filename ?? "file",
          sizeBytes: metadata?.sizeBytes ?? 0,
          sha256: metadata?.sha256 ?? "",
        };
      }),
      settlement: !settlement ? null : asCreator ? {
        status: settlement.status, currency: settlement.currency,
        agreedFeeCents: settlement.agreedFeeCents, platformFeeCents: settlement.creatorFeeCents,
        mentorShareCents: settlement.mentorShareCents, campaignBonusNetCents: settlement.campaignBonusNetCents,
        payoutCents: settlement.creatorNetCents,
      } : {
        status: settlement.status, currency: settlement.currency,
        agreedFeeCents: settlement.agreedFeeCents, bookingFeeCents: settlement.creatorFeeCents,
        bonusSpendCents: settlement.bonusSpendCents, chargeCents: settlement.businessChargeCents,
      },
      actions: {
        accept: asCreator && booking.status === "requested",
        deliver: asCreator && (booking.status === "accepted" || booking.status === "changes_requested") && !booking.mentorship,
        approve: isRequester(actor, booking) && booking.status === "delivered",
        requestChanges: isRequester(actor, booking) && booking.status === "delivered",
        review: isRequester(actor, booking) && booking.status === "approved" && !reviews.forBooking(booking.id),
        replyToReview: asCreator && Boolean(reviews.forBooking(booking.id)) && !reviews.forBooking(booking.id)?.reply,
      },
    };
  }

  function safeBrief(actor, briefId) {
    try {
      const draft = studio.get(actor, briefId);
      return { id: draft.id, title: draft.content.title, objective: draft.content.objective };
    } catch {
      return { id: briefId, title: "Attached brief", objective: "" };
    }
  }

  function summary(booking, actor) {
    const view = describe(booking, actor);
    return {
      id: view.id, status: view.status, title: view.terms.scope, feeCents: view.terms.feeCents,
      currency: view.terms.currency, deadline: view.terms.deadline, viewerRole: view.viewerRole,
      counterpart: view.viewerRole === "creator" ? view.requester.name : view.creator.name,
      updatedAt: booking.history.at(-1).at,
    };
  }

  router.get("/api/bookings", (ctx) => {
    const actor = ctx.actor();
    const seen = new Map();
    for (const booking of [...bookings.forCreator(actor.userId), ...bookings.forRequester(actor)]) {
      seen.set(booking.id, booking);
    }
    return [200, [...seen.values()].map((booking) => summary(booking, actor))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))];
  });

  /** Book a published Creator Hub service. Price and terms come from the server, never the client. */
  router.post("/api/bookings", async (ctx) => {
    const actor = ctx.actor();
    if (!trust.isContactVerified(actor.userId)) {
      throw new BookingError("FORBIDDEN", "Verify your email and phone before booking, so the creator knows you're real.");
    }
    const body = await readJson(ctx.request, 8 * 1024);
    if (typeof body.handle !== "string" || typeof body.serviceId !== "string" || typeof body.deadline !== "string") {
      throw new BookingError("VALIDATION", "Choose a service and a deadline.");
    }
    const { creatorId, service } = hub.publishedService(body.handle, body.serviceId);
    const brief = typeof body.briefId === "string" && body.briefId
      ? studio.approvedBrief(actor, body.briefId).ref : undefined;
    const businessId = brief?.businessId ?? managedBusinessId(actor);
    const booking = requestBooking({
      id: randomUUID(),
      offer: {
        id: service.id, creatorId, feeCents: service.priceCents, currency: service.currency,
        scope: service.title, usageRights: service.usageRights,
      },
      brief,
      businessId,
      deadline: body.deadline,
      requirements: typeof body.requirements === "string" ? body.requirements : undefined,
    }, actor);
    bookings.save(booking, service.id);
    return [201, describe(booking, actor)];
  });

  router.get("/api/bookings/:id", (ctx) => [200, describe(load(ctx), ctx.actor())]);

  const transitions = {
    accept: (booking, actor) => acceptBooking(booking, actor),
    approve: (booking, actor) => approve(booking, actor),
    "request-changes": (booking, actor, body) => requestChanges(booking, String(body.note ?? ""), actor),
  };
  for (const [action, apply] of Object.entries(transitions)) {
    router.post(`/api/bookings/:id/${action}`, async (ctx) => {
      const actor = ctx.actor();
      const booking = load(ctx);
      const body = action === "request-changes" ? await readJson(ctx.request, 8 * 1024) : {};
      const updated = bookings.save(apply(booking, actor, body));
      return [200, describe(updated, actor)];
    });
  }

  router.post("/api/bookings/:id/review", async (ctx) => {
    const actor = ctx.actor();
    const booking = load(ctx);
    reviews.leave(actor, booking, await readJson(ctx.request, 4 * 1024));
    return [201, describe(booking, actor)];
  });
  router.post("/api/bookings/:id/review/reply", async (ctx) => {
    const actor = ctx.actor();
    const booking = load(ctx);
    const body = await readJson(ctx.request, 4 * 1024);
    reviews.reply(actor, booking, body.reply);
    return [200, describe(booking, actor)];
  });

  /** The creator uploads the work; it is saved to their Vault (fingerprinted) and delivered by its asset id. */
  router.post("/api/bookings/:id/deliver", async (ctx) => {
    const actor = ctx.actor();
    const booking = load(ctx);
    if (ctx.request.headers["content-type"] !== "application/octet-stream") {
      throw new VaultError("VALIDATION", "Send the file bytes as application/octet-stream.");
    }
    const note = (ctx.url.searchParams.get("note") ?? "").trim().slice(0, 500);
    const assetId = randomUUID();
    // Check the transition before storing anything.
    const updated = deliver(booking, { id: randomUUID(), fileRef: assetId, ...(note ? { note } : {}) }, actor);
    const content = await readBody(ctx.request, maxAssetBytes, new VaultError("TOO_LARGE", "Files must be 5 MiB or smaller."));
    vault.save(actor, ctx.url.searchParams.get("filename") ?? "", content,
      { project: booking.terms.scope.slice(0, 120) }, { id: assetId, bookingId: booking.id });
    bookings.save(updated);
    return [200, describe(updated, actor)];
  });

  function deliverable(ctx) {
    const actor = ctx.actor();
    const booking = load(ctx);
    if (!isParty(actor, booking)) throw new BookingError("FORBIDDEN", "Only the booking's parties can open its files.");
    const found = booking.deliverables.find((entry) => entry.id === ctx.params.deliverableId);
    const asset = found && vault.loadUnchecked(found.fileRef);
    if (!asset) throw notFound("That file does not exist.");
    return asset;
  }
  router.get("/api/bookings/:id/deliverables/:deliverableId", (ctx) => {
    const asset = deliverable(ctx);
    return download(asset.content, asset.metadata.filename);
  });
  router.get("/api/bookings/:id/deliverables/:deliverableId/preview", (ctx) => {
    const asset = deliverable(ctx);
    const type = imageType(asset.content);
    if (!type) throw notFound("No preview for this file type.");
    return image(asset.content, type);
  });

  // D8: simulated money views
  router.get("/api/earnings", (ctx) => {
    const actor = ctx.actor();
    requireRole(actor, "creator");
    return [200, creatorEarnings(bookings.forCreator(actor.userId), actor.userId, campaigns.purchases)];
  });
  router.get("/api/earnings.csv", (ctx) => {
    const actor = ctx.actor();
    requireRole(actor, "creator");
    const earnings = creatorEarnings(bookings.forCreator(actor.userId), actor.userId, campaigns.purchases);
    return download(Buffer.from(earningsCsv(earnings)), "rebook-simulated-earnings.csv", "text/csv; charset=utf-8");
  });
  router.get("/api/payments", (ctx) => [200, requesterPayments(bookings.forRequester(ctx.actor()), campaigns.purchases)]);

  // D7 campaign add-on (business bookings only). Redemption state is in memory.
  router.post("/api/bookings/:id/campaign", (ctx) => {
    const actor = ctx.actor();
    const booking = load(ctx);
    if (!booking.businessId) throw new BookingError("VALIDATION", "Campaigns are for business bookings.");
    requireBusinessRole(actor, booking.businessId, "manager");
    if (booking.status !== "approved") {
      throw new BookingError("INVALID_TRANSITION", "The business must approve the booking first.");
    }
    const lane = ctx.url.searchParams.get("lane");
    if (lane !== null && lane !== "production" && lane !== "influencer") {
      throw new BookingError("VALIDATION", "Choose production or influencer for the campaign lane.");
    }
    const existing = campaigns.byBooking.get(booking.id);
    if (existing) {
      if (lane !== null && lane !== existing.lane) {
        throw new BookingError("INVALID_TRANSITION", "The active campaign lane cannot be changed.");
      }
      return [200, existing];
    }
    const chosen = lane ?? "production";
    const now = Date.now();
    const campaign = {
      id: booking.id, bookingId: booking.id, businessId: booking.businessId, lane: chosen,
      startsAt: now, endsAt: now + 60 * 60 * 1000,
      bonusCents: chosen === "influencer" ? 2000 : 0,
      bonusCapCents: chosen === "influencer" ? 20000 : 0,
    };
    campaigns.redemptions.registerCampaign(campaign);
    campaigns.byBooking.set(booking.id, campaign);
    campaigns.purchases.set(booking.id, new Map());
    return [201, campaign];
  });

  const campaignFor = (id) => {
    const campaign = campaigns.byBooking.get(id);
    if (!campaign) throw notFound("That campaign does not exist.");
    return campaign;
  };
  router.post("/api/campaigns/:id/tokens", (ctx) => [201, campaigns.redemptions.issueToken(ctx.params.id)]);
  router.post("/api/campaigns/:id/shown", async (ctx) => {
    const { token } = await readJson(ctx.request, 1024);
    campaigns.redemptions.markShown(ctx.params.id, String(token ?? ""));
    return [204];
  });
  router.post("/api/campaigns/:id/confirm", async (ctx) => {
    const actor = ctx.actor();
    const { token, saleCents } = await readJson(ctx.request, 1024);
    if (typeof saleCents !== "number") throw new HttpError("VALIDATION", "Enter the sale amount.", 422);
    const result = campaigns.redemptions.confirm({ campaignId: ctx.params.id, token: String(token ?? ""), saleCents }, actor);
    campaigns.purchases.get(ctx.params.id)?.set(result.id, result);
    return [200, result];
  });
  router.get("/api/campaigns/:id/results", (ctx) => {
    const actor = ctx.actor();
    const campaign = campaignFor(ctx.params.id);
    requireBusinessRole(actor, campaign.businessId, "manager");
    const confirmed = [...campaigns.purchases.get(campaign.id).values()];
    const settlement = simulatedSettlement(bookings.get(campaign.bookingId), confirmed);
    return [200, {
      lane: campaign.lane,
      confirmedCount: confirmed.length,
      bonusSpendCents: settlement.bonusSpendCents,
      attributedSalesCents: confirmed.reduce((sum, purchase) => sum + purchase.saleCents, 0),
      unconfirmedShownCount: campaigns.redemptions.countUnconfirmedShown(campaign.id),
      redemptions: confirmed,
      settlement: {
        status: settlement.status, currency: settlement.currency,
        businessChargeCents: settlement.businessChargeCents, creatorPoolCents: settlement.creatorPoolCents,
        creatorNetCents: settlement.creatorNetCents, mentorShareCents: settlement.mentorShareCents,
        platformFeeCents: settlement.platformFeeCents,
      },
    }];
  });
}
