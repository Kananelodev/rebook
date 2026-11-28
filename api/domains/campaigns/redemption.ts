import { createHash, randomBytes, randomUUID } from "node:crypto";

export interface CashierActor {
  userId: string;
  memberships: ReadonlyArray<{ businessId: string; role: string }>;
}

export interface Campaign {
  id: string;
  bookingId: string;
  businessId: string;
  startsAt: number;
  endsAt: number;
  lane: "production" | "influencer";
  bonusCents: number;
  bonusCapCents: number;
}

export interface Redemption {
  id: string;
  campaignId: string;
  bookingId: string;
  confirmedBy: string;
  confirmedAt: number;
  saleCents: number;
  bonusCents: number;
  businessBonusChargeCents: number;
  creatorBonusEarningsCents: number;
  platformBonusFeeCents: number;
}

interface TokenRecord {
  campaignId: string;
  expiresAt: number;
  shownAt?: number;
  redemption?: Redemption;
}

type ErrorCode = "FORBIDDEN" | "INACTIVE" | "INVALID_TOKEN" | "EXPIRED" | "CONFLICT" | "VALIDATION";

export class RedemptionError extends Error {
  readonly code: ErrorCode;

  constructor(code: ErrorCode, message: string) {
    super(message);
    this.name = "RedemptionError";
    this.code = code;
  }
}

function tokenDigest(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function validCents(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 0;
}

/** Keep one instance per demo process. Each change is synchronous. */
export class DemoRedemptions {
  private readonly campaigns = new Map<string, Campaign>();
  private readonly tokens = new Map<string, TokenRecord>();
  private readonly awardedCents = new Map<string, number>();

  /** Called by server code using an approved booking and its agreed terms. */
  registerCampaign(campaign: Campaign): void {
    if (
      !campaign.id || !campaign.bookingId || !campaign.businessId ||
      !Number.isSafeInteger(campaign.startsAt) ||
      !Number.isSafeInteger(campaign.endsAt) ||
      campaign.startsAt >= campaign.endsAt ||
      !validCents(campaign.bonusCents) || !validCents(campaign.bonusCapCents) ||
      (campaign.lane !== "production" && campaign.lane !== "influencer") ||
      (campaign.lane === "production" && (campaign.bonusCents !== 0 || campaign.bonusCapCents !== 0)) ||
      !Number.isSafeInteger(campaign.bonusCents + Math.round(campaign.bonusCents / 10)) ||
      this.campaigns.has(campaign.id)
    ) {
      throw new RedemptionError("VALIDATION", "Invalid or duplicate campaign.");
    }
    this.campaigns.set(campaign.id, { ...campaign });
  }

  issueToken(campaignId: string, now = Date.now()): { token: string; expiresAt: number } {
    const campaign = this.activeCampaign(campaignId, now);
    const token = randomBytes(24).toString("base64url");
    const expiresAt = Math.min(campaign.endsAt, now + 5 * 60_000);
    this.tokens.set(tokenDigest(token), { campaignId, expiresAt });
    return { token, expiresAt };
  }

  /** Record that the shopper presented a token. No sale or bonus is recorded. */
  markShown(campaignId: string, token: string, now = Date.now()): void {
    const record = this.findToken(campaignId, token);
    if (record.expiresAt <= now) {
      throw new RedemptionError("EXPIRED", "This token has expired.");
    }
    record.shownAt ??= now;
  }

  countUnconfirmedShown(campaignId: string): number {
    return Array.from(this.tokens.values()).filter(
      (record) => record.campaignId === campaignId &&
        record.shownAt !== undefined && !record.redemption,
    ).length;
  }

  confirm(
    input: { campaignId: string; token: string; saleCents: number },
    actor: CashierActor,
    now = Date.now(),
  ): Redemption {
    const campaign = this.campaigns.get(input.campaignId);
    if (!campaign || !actor.memberships.some(
      (member) => member.businessId === campaign.businessId && member.role === "cashier",
    )) {
      throw new RedemptionError("FORBIDDEN", "Only a cashier for this business can confirm a purchase.");
    }
    if (!validCents(input.saleCents) || input.saleCents === 0) {
      throw new RedemptionError("VALIDATION", "Enter a positive amount in whole cents.");
    }
    const record = this.findToken(campaign.id, input.token);
    if (record.redemption) {
      if (record.redemption.saleCents !== input.saleCents) {
        throw new RedemptionError("CONFLICT", "This purchase was confirmed with a different amount.");
      }
      return { ...record.redemption };
    }
    if (record.expiresAt <= now) {
      throw new RedemptionError("EXPIRED", "This token has expired.");
    }
    this.activeCampaign(campaign.id, now);

    const awarded = this.awardedCents.get(campaign.id) ?? 0;
    const bonusCents = campaign.bonusCents <= campaign.bonusCapCents - awarded
      ? campaign.bonusCents
      : 0;
    const feePerSideCents = Math.round(bonusCents / 10);
    const redemption = {
      id: randomUUID(),
      campaignId: campaign.id,
      bookingId: campaign.bookingId,
      confirmedBy: actor.userId,
      confirmedAt: now,
      saleCents: input.saleCents,
      bonusCents,
      businessBonusChargeCents: bonusCents + feePerSideCents,
      creatorBonusEarningsCents: bonusCents - feePerSideCents,
      platformBonusFeeCents: 2 * feePerSideCents,
    };
    record.redemption = redemption;
    this.awardedCents.set(campaign.id, awarded + bonusCents);
    return { ...redemption };
  }

  private findToken(campaignId: string, token: string): TokenRecord {
    const record = typeof token === "string" && /^[A-Za-z0-9_-]{32}$/.test(token)
      ? this.tokens.get(tokenDigest(token))
      : undefined;
    if (!record || record.campaignId !== campaignId) {
      throw new RedemptionError("INVALID_TOKEN", "This token is invalid for the campaign.");
    }
    return record;
  }

  private activeCampaign(campaignId: string, now: number): Campaign {
    const campaign = this.campaigns.get(campaignId);
    if (!campaign || now < campaign.startsAt || now >= campaign.endsAt) {
      throw new RedemptionError("INACTIVE", "This campaign is not active.");
    }
    return campaign;
  }
}
