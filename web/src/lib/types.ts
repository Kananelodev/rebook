export type Role = "learner" | "creator" | "client" | "manager" | "cashier" | "admin";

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
  category?: string;
  province?: string;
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
  category?: string;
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
  category?: string;
  province?: string;
  reviews?: ReviewSummary;
  badges?: Badge[];
  idVerified?: boolean;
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
  idVerified?: boolean;
  categories?: string[];
  province?: string;
  completedJobs?: number;
  rating?: number | null;
  reviewCount?: number;
  academyBadges?: number;
}

export interface Review {
  bookingId: string;
  rating: number;
  comment: string;
  reply?: string;
  reviewerName?: string;
  createdAt: string;
}

export interface ReviewSummary { count: number; average: number | null; recent: Review[] }

export type JobStatus = "open" | "hired" | "closed";
export type ApplicationStatus = "submitted" | "shortlisted" | "hired" | "declined" | "withdrawn";

export interface Job {
  id: string;
  businessId: string;
  businessName?: string;
  title: string;
  category: string;
  description: string;
  briefId?: string;
  budgetCents: number;
  deadline: string;
  location: string;
  province: string;
  deliverables: string;
  usageRights: string;
  status: JobStatus;
  bookingId?: string;
  createdAt: string;
  applicationCount?: number;
}

export interface Application {
  id: string;
  jobId: string;
  creatorId: string;
  note: string;
  quoteCents: number;
  portfolio: string[];
  status: ApplicationStatus;
  createdAt: string;
}

export interface Applicant extends Application {
  creator: { name: string; handle: string | null; idVerified: boolean; completedJobs: number; rating: number | null; reviewCount: number };
  portfolioUrls: string[];
}

export interface JobView {
  job: Job;
  viewerRole: "business" | "creator";
  applications: Applicant[];
  myApplication: Application | null;
  invitedHandles?: string[];
  invited?: boolean;
}

export type CourseStatus = "draft" | "in_review" | "published" | "rejected";

export interface Course {
  id: string;
  instructorId: string;
  instructorName?: string;
  instructorHandle: string | null;
  title: string;
  category: string;
  level: "beginner" | "intermediate";
  summary: string;
  task: { title: string; brief: string; rubric: string[] };
  status: CourseStatus;
  reviewNote?: string;
  sample: boolean;
  lessonCount?: number;
  learnerCount?: number;
  graduateCount?: number;
  updatedAt: string;
  publishedAt?: string;
}

export interface Lesson { id: string; position: number; title: string; body: string; mediaUrl: string }

export interface Submission {
  id: string;
  courseId: string;
  learnerId: string;
  learnerName?: string;
  vaultAssetId: string;
  note: string;
  status: "submitted" | "passed" | "needs_work";
  feedback: string;
  reviewedAt?: string;
  updatedAt: string;
}

export interface CourseProgress { completedLessonIds: string[]; completed: number; total: number; submission: Submission | null }

export interface CourseView {
  course: Course;
  lessons: Lesson[];
  enrolled: boolean;
  isInstructor: boolean;
  progress: CourseProgress | null;
  canSubmit: boolean;
}

export interface Badge { courseId: string; title: string; instructorName: string; earnedAt: string }

export interface AcademyMe { courses: (Course & { progress: CourseProgress })[]; badges: Badge[]; canTeach: boolean }

export interface Teaching { canTeach: boolean; courses: (Course & { awaitingFeedback: number })[] }

export interface TeachView { course: Course; lessons: Lesson[]; submissions: Submission[] }

export interface Match extends CreatorCard {
  score: number;
  reason: string;
  invited?: boolean;
}

export interface MatchResult {
  matches: Match[];
  source: "ai" | "ranked";
  notice?: string;
  job?: { title: string; description: string; deliverables: string; usageRights: string };
}

export interface MyApplication extends Application { jobTitle: string; jobStatus: JobStatus; businessName: string }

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
  trust?: { creatorIdVerified: boolean; requester: { kind: "business" | "client"; verified: boolean } };
  history: { from: BookingStatus | null; to: BookingStatus; by: string; byName: string; at: string; note?: string }[];
  deliverables: { id: string; note: string; submittedAt: string; filename: string; sizeBytes: number; sha256: string }[];
  settlement: null | {
    status: "simulated"; currency: string; agreedFeeCents: number;
    platformFeeCents?: number; mentorShareCents?: number; campaignBonusNetCents?: number; payoutCents?: number;
    bookingFeeCents?: number; bonusSpendCents?: number; chargeCents?: number;
  };
  review?: Review | null;
  actions: { accept: boolean; deliver: boolean; approve: boolean; requestChanges: boolean; review?: boolean; replyToReview?: boolean };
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

export type VerificationStatus = "collecting" | "pending" | "approved" | "rejected";

export interface Verification {
  id: string;
  status: VerificationStatus;
  details: Record<string, string>;
  documents: string[];
  submittedAt?: string;
  decidedAt?: string;
  reason?: string;
}

export interface TrustStatus {
  level: 0 | 1 | 2;
  contact: {
    email: { target: string | null; verified: boolean };
    phone: { target: string | null; verified: boolean };
  };
  identity: Verification | null;
  business: { businessId: string; businessName: string; verification: Verification | null } | null;
  idVerified: boolean;
  businessVerified: boolean;
  consentText: string;
}

export interface QueueItem extends Verification {
  kind: "person" | "business";
  accountName: string;
  businessName?: string;
}

export interface ReportItem {
  itemId?: string;
  itemTitle?: string;
  evidenceUrl?: string;
  decisionNote?: string;
  id: string;
  handle: string;
  reason: string;
  details: string;
  reporter: string;
  status: "open" | "resolved";
  outcome?: string;
  createdAt: string;
}
