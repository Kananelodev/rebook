export type Role = "learner" | "creator" | "client" | "manager" | "cashier";

export interface Me {
  requiredTermsVersion?: string | null;
  avatarUrl?: string;
  userId: string;
  displayName: string;
  roles: Role[];
  memberships: { businessId: string; businessName: string; role: "manager" | "cashier" }[];
  creatorHandle?: string | null;
}

export interface AppConfig {
  demoMode: boolean;
  aiEnabled: boolean;
  googleClientId?: string;
  creatorReviewEnabled?: boolean;
}

export interface Asset {
  id: string;
  filename: string;
  sizeBytes: number;
  sha256: string;
  uploadedAt: string;
  project?: string;
  version?: string;
  publicationUrl?: string;
  bookingId?: string;
}

export interface Profile {
  handle: string;
  displayName: string;
  discipline: string;
  location: string;
  bio: string;
  links: { label: string; url: string }[];
  published: boolean;
}

export interface PortfolioItem {
  id: string;
  vaultAssetId: string;
  title: string;
  caption: string;
  published: boolean;
  permissionConfirmedAt?: string;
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
  published?: boolean;
}

export interface HubOwnView {
  avatarUrl?: string;
  profile: Profile | null;
  items: PortfolioItem[];
  services: Service[];
  checklist: { profile: boolean; portfolio: boolean; service: boolean; published: boolean };
}

export interface PublicHub {
  avatarUrl?: string;
  handle: string;
  displayName: string;
  discipline: string;
  location: string;
  bio: string;
  links: { label: string; url: string }[];
  completedJobs: number;
  sample?: boolean;
  items: { id: string; title: string; caption: string; mediaUrl: string }[];
  services: Service[];
}

export interface CreatorCard {
  avatarUrl?: string;
  handle: string;
  displayName: string;
  discipline: string;
  location: string;
  fromPriceCents: number | null;
  coverUrl: string | null;
}

export type BookingStatus = "requested" | "accepted" | "delivered" | "changes_requested" | "approved";

export interface Terms {
  feeCents: number;
  currency: string;
  scope: string;
  usageRights: string;
  deadline: string;
}

export interface BookingView {
  id: string;
  status: BookingStatus;
  locked: boolean;
  terms: Terms;
  requirements: string;
  payment: { status: "secured"; simulated: true; at: string } | null;
  brief: { id: string; title: string; objective: string } | null;
  viewerRole: "creator" | "requester";
  creator: { userId: string; name: string; handle: string | null };
  requester: { kind: "business" | "client"; name: string };
  mentorId: string | null;
  history: { from: BookingStatus | null; to: BookingStatus; by: string; byName: string; at: string; note?: string }[];
  deliverables: { id: string; note: string; submittedAt: string; filename: string; sizeBytes: number; sha256: string }[];
  settlement: null | {
    status: "simulated"; currency: string; agreedFeeCents: number;
    platformFeeCents?: number; mentorShareCents?: number; campaignBonusNetCents?: number; payoutCents?: number;
    bookingFeeCents?: number; bonusSpendCents?: number; chargeCents?: number;
  };
  actions: { accept: boolean; deliver: boolean; approve: boolean; requestChanges: boolean };
}

export interface BookingSummary {
  id: string;
  status: BookingStatus;
  title: string;
  feeCents: number;
  currency: string;
  deadline: string;
  viewerRole: "creator" | "requester";
  counterpart: string;
  updatedAt: string;
}

export interface PlanContent {
  title: string;
  summary: string;
  outline: string[];
  checklist: string[];
  schedule: { when: string; task: string }[];
  clipIdeas: string[];
  captions: { platform: string; text: string }[];
}

export interface BriefContent {
  title: string;
  objective: string;
  audience: string;
  keyMessages: string[];
  deliverables: string[];
  mandatories: string[];
  timeline: string;
}

export interface Draft<C = PlanContent | BriefContent> {
  id: string;
  kind: "production_plan" | "brief";
  status: "draft" | "approved";
  source: "ai" | "template";
  notice?: string;
  businessId?: string;
  input: Record<string, unknown>;
  content: C;
  createdAt: string;
  updatedAt: string;
  approvedAt?: string;
}
