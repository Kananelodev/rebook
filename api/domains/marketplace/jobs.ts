/**
 * Job posts (marketplace core). A verified business posts a job; ID-verified
 * creators apply with a quote; hiring one application creates the same
 * protected booking as booking a service, and declines the others.
 *
 * Job:         open → hired | closed
 * Application: submitted → shortlisted → hired | declined   (or withdrawn by the creator)
 */
import { randomUUID } from "node:crypto";
import type { Db } from "../../adapters/db.ts";
import { type Actor, requireBusinessRole, requireRole } from "../accounts/accounts.ts";
import { type Booking, type BriefRef, requestBooking } from "./booking.ts";
import type { BookingStore } from "./store.ts";
import { isCategory, isProvince } from "./catalog.ts";

type ErrorCode = "VALIDATION" | "FORBIDDEN" | "NOT_FOUND" | "CONFLICT" | "INVALID_TRANSITION";

export class JobError extends Error {
  readonly code: ErrorCode;

  constructor(code: ErrorCode, message: string) {
    super(message);
    this.name = "JobError";
    this.code = code;
  }
}

export interface JobTrust {
  isIdVerified(userId: string): boolean;
  isBusinessVerified(businessId: string): boolean;
}

const maxCents = 10_000_000; // R100 000

function text(value: unknown, field: string, max: number, required = true): string {
  const trimmed = typeof value === "string" ? value.trim() : "";
  if (required && !trimmed) throw new JobError("VALIDATION", `Enter ${field}.`);
  if (trimmed.length > max || /[\x00-\x09\x0b\x0c\x0e-\x1f\x7f]/u.test(trimmed)) {
    throw new JobError("VALIDATION", `Keep ${field} under ${max} characters.`);
  }
  return trimmed;
}

function cents(value: unknown, field: string): number {
  if (!Number.isSafeInteger(value) || (value as number) <= 0 || (value as number) > maxCents) {
    throw new JobError("VALIDATION", `Enter ${field} between R0.01 and R100 000.`);
  }
  return value as number;
}

function futureDate(value: unknown, today: Date): string {
  const date = String(value ?? "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) {
    throw new JobError("VALIDATION", "Choose a deadline date.");
  }
  if (date < today.toISOString().slice(0, 10)) throw new JobError("VALIDATION", "The deadline can't be in the past.");
  return date;
}

const toJob = (row: Record<string, unknown>) => ({
  id: String(row.id),
  businessId: String(row.business_id),
  businessName: row.business_name ? String(row.business_name) : undefined,
  title: String(row.title),
  category: String(row.category),
  description: String(row.description),
  briefId: row.brief_id ? String(row.brief_id) : undefined,
  budgetCents: Number(row.budget_cents),
  deadline: String(row.deadline),
  location: String(row.location),
  province: String(row.province),
  deliverables: String(row.deliverables),
  usageRights: String(row.usage_rights),
  status: row.status as "open" | "hired" | "closed",
  bookingId: row.booking_id ? String(row.booking_id) : undefined,
  createdAt: String(row.created_at),
  applicationCount: row.application_count === undefined ? undefined : Number(row.application_count),
});

const toApplication = (row: Record<string, unknown>) => ({
  id: String(row.id),
  jobId: String(row.job_id),
  creatorId: String(row.creator_id),
  note: String(row.note),
  quoteCents: Number(row.quote_cents),
  portfolio: JSON.parse(String(row.portfolio)) as string[],
  status: row.status as "submitted" | "shortlisted" | "hired" | "declined" | "withdrawn",
  createdAt: String(row.created_at),
});

export type Job = ReturnType<typeof toJob>;
export type Application = ReturnType<typeof toApplication>;

export function createJobs(db: Db, bookings: BookingStore, trust: JobTrust, { hideSamples = false } = {}) {
  // Outside demo mode, work posted by the fictional seeded people stays in the database but is never shown publicly.
  const isSampleUser = (userId: string) =>
    hideSamples && Boolean(db.prepare("SELECT 1 FROM users WHERE id = ? AND is_demo = 1").get(userId));
  const notSample = hideSamples ? " AND NOT EXISTS (SELECT 1 FROM users su WHERE su.id = j.created_by AND su.is_demo = 1)" : "";
  const jobSelect = `SELECT j.*, b.name AS business_name,
      (SELECT COUNT(*) FROM job_applications a WHERE a.job_id = j.id AND a.status <> 'withdrawn') AS application_count
    FROM jobs j JOIN businesses b ON b.id = j.business_id`;

  function loadJob(id: string) {
    const row = db.prepare(`${jobSelect} WHERE j.id = ?`).get(id);
    if (!row) throw new JobError("NOT_FOUND", "That job does not exist.");
    return toJob(row);
  }

  function loadApplication(id: string) {
    const row = db.prepare("SELECT * FROM job_applications WHERE id = ?").get(id);
    if (!row) throw new JobError("NOT_FOUND", "That application does not exist.");
    return toApplication(row);
  }

  const isJobManager = (actor: Actor, job: Job) =>
    actor.memberships.some((m) => m.businessId === job.businessId && m.role === "manager");

  function setApplication(id: string, status: Application["status"], now: Date) {
    db.prepare("UPDATE job_applications SET status = ?, updated_at = ? WHERE id = ?").run(status, now.toISOString(), id);
  }

  return {
    /** A verified business posts a job. An approved brief can be attached by the caller. */
    post(actor: Actor, input: Record<string, unknown>, brief?: BriefRef, now = new Date()): Job {
      const membership = actor.memberships.find((m) => m.role === "manager");
      if (!membership) throw new JobError("FORBIDDEN", "Only a business can post jobs.");
      requireBusinessRole(actor, membership.businessId, "manager");
      if (!trust.isBusinessVerified(membership.businessId)) {
        throw new JobError("FORBIDDEN", "Verify your business before posting jobs, so creators know the work is real.");
      }
      if (brief && (brief.status !== "approved" || brief.businessId !== membership.businessId)) {
        throw new JobError("VALIDATION", "Attach an approved brief from your business.");
      }
      if (!isCategory(input.category)) throw new JobError("VALIDATION", "Choose a category.");
      const province = input.province ? String(input.province) : "";
      if (province && !isProvince(province)) throw new JobError("VALIDATION", "Choose a province.");
      const id = randomUUID();
      const at = now.toISOString();
      db.prepare(`INSERT INTO jobs (id, business_id, created_by, title, category, description, brief_id, budget_cents,
        deadline, location, province, deliverables, usage_rights, status, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?)`)
        .run(id, membership.businessId, actor.userId, text(input.title, "a job title", 100), input.category as string,
          text(input.description, "what you need", 2000), brief?.id ?? null, cents(input.budgetCents, "a budget"),
          futureDate(input.deadline, now), text(input.location, "the location", 120, false), province,
          text(input.deliverables, "the deliverables", 400), text(input.usageRights, "the usage rights", 300), at, at);
      return loadJob(id);
    },

    /** Open jobs for creators to browse, newest first. */
    listOpen(filters: { category?: unknown; province?: unknown } = {}): Job[] {
      const where = ["j.status = 'open'"];
      const params: string[] = [];
      if (isCategory(filters.category)) { where.push("j.category = ?"); params.push(filters.category); }
      if (isProvince(filters.province)) { where.push("j.province = ?"); params.push(filters.province); }
      return db.prepare(`${jobSelect} WHERE ${where.join(" AND ")}${notSample} ORDER BY j.created_at DESC LIMIT 100`).all(...params).map(toJob);
    },

    /** Jobs posted by the actor's businesses. */
    listMine(actor: Actor): Job[] {
      const ids = actor.memberships.filter((m) => m.role === "manager").map((m) => m.businessId);
      if (!ids.length) return [];
      return db.prepare(`${jobSelect} WHERE j.business_id IN (${ids.map(() => "?").join(",")}) ORDER BY j.created_at DESC`)
        .all(...ids).map(toJob);
    },

    /** The job, plus every application (for its business) or the creator's own application. */
    view(actor: Actor, id: string) {
      const job = loadJob(id);
      const manager = isJobManager(actor, job);
      if (!manager && (job.status !== "open" || isSampleUser(String(db.prepare("SELECT created_by FROM jobs WHERE id = ?").get(id)!.created_by))) && !db.prepare("SELECT 1 FROM job_applications WHERE job_id = ? AND creator_id = ?").get(id, actor.userId)) {
        throw new JobError("NOT_FOUND", "That job is no longer open.");
      }
      const applications = manager
        ? db.prepare("SELECT * FROM job_applications WHERE job_id = ? AND status <> 'withdrawn' ORDER BY created_at").all(id).map(toApplication)
        : [];
      const mine = db.prepare("SELECT * FROM job_applications WHERE job_id = ? AND creator_id = ?").get(id, actor.userId);
      const invitedHandles = manager
        ? db.prepare(`SELECT p.handle FROM job_invites i JOIN creator_profiles p ON p.user_id = i.creator_id WHERE i.job_id = ?`)
          .all(id).map((row) => String(row.handle))
        : [];
      const invited = !manager && Boolean(db.prepare("SELECT 1 FROM job_invites WHERE job_id = ? AND creator_id = ?").get(id, actor.userId));
      return {
        job, viewerRole: manager ? "business" as const : "creator" as const, applications,
        myApplication: mine ? toApplication(mine) : null, invitedHandles, invited,
      };
    },

    apply(actor: Actor, jobId: string, input: Record<string, unknown>, now = new Date()): Application {
      requireRole(actor, "creator");
      if (!trust.isIdVerified(actor.userId)) throw new JobError("FORBIDDEN", "Verify your ID before applying for jobs.");
      const job = loadJob(jobId);
      if (isSampleUser(String(db.prepare("SELECT created_by FROM jobs WHERE id = ?").get(jobId)!.created_by))) throw new JobError("NOT_FOUND", "That job does not exist.");
      if (job.status !== "open") throw new JobError("INVALID_TRANSITION", "This job is no longer open.");
      if (isJobManager(actor, job)) throw new JobError("VALIDATION", "You can't apply to your own job.");
      const existing = db.prepare("SELECT * FROM job_applications WHERE job_id = ? AND creator_id = ?").get(jobId, actor.userId);
      if (existing && existing.status !== "withdrawn") throw new JobError("CONFLICT", "You've already applied for this job.");
      const portfolio = Array.isArray(input.portfolio) ? [...new Set(input.portfolio.map(String))].slice(0, 6) : [];
      const owned = portfolio.filter((itemId) =>
        db.prepare("SELECT 1 FROM portfolio_items WHERE id = ? AND creator_id = ? AND published = 1").get(itemId, actor.userId));
      const note = text(input.note, "a short note", 1000);
      const quote = cents(input.quoteCents, "your quote");
      const at = now.toISOString();
      if (existing) {
        db.prepare(`UPDATE job_applications SET note = ?, quote_cents = ?, portfolio = ?, status = 'submitted', updated_at = ?
          WHERE id = ?`).run(note, quote, JSON.stringify(owned), at, existing.id);
        return loadApplication(String(existing.id));
      }
      const id = randomUUID();
      db.prepare(`INSERT INTO job_applications (id, job_id, creator_id, note, quote_cents, portfolio, status, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, 'submitted', ?, ?)`).run(id, jobId, actor.userId, note, quote, JSON.stringify(owned), at, at);
      return loadApplication(id);
    },

    withdraw(actor: Actor, applicationId: string, now = new Date()): Application {
      const application = loadApplication(applicationId);
      if (application.creatorId !== actor.userId) throw new JobError("NOT_FOUND", "That application does not exist.");
      if (!["submitted", "shortlisted"].includes(application.status)) {
        throw new JobError("INVALID_TRANSITION", "This application can no longer be withdrawn.");
      }
      setApplication(applicationId, "withdrawn", now);
      return loadApplication(applicationId);
    },

    shortlist(actor: Actor, applicationId: string, now = new Date()): Application {
      const application = loadApplication(applicationId);
      const job = loadJob(application.jobId);
      if (!isJobManager(actor, job)) throw new JobError("FORBIDDEN", "Only the business that posted the job can shortlist.");
      if (job.status !== "open" || application.status !== "submitted") {
        throw new JobError("INVALID_TRANSITION", "Only new applications on open jobs can be shortlisted.");
      }
      setApplication(applicationId, "shortlisted", now);
      return loadApplication(applicationId);
    },

    /**
     * Hire one applicant: the quote becomes the booking fee, the job's terms become
     * the booking terms, the job closes and the other applicants are declined.
     */
    hire(actor: Actor, applicationId: string, brief?: BriefRef, now = new Date()): Booking {
      const application = loadApplication(applicationId);
      const job = loadJob(application.jobId);
      if (!isJobManager(actor, job)) throw new JobError("FORBIDDEN", "Only the business that posted the job can hire.");
      if (job.status !== "open") throw new JobError("INVALID_TRANSITION", "This job has already been filled or closed.");
      if (!["submitted", "shortlisted"].includes(application.status)) {
        throw new JobError("INVALID_TRANSITION", "This application can't be hired.");
      }
      const booking = requestBooking({
        id: randomUUID(),
        offer: {
          id: `job-${job.id}`, creatorId: application.creatorId, feeCents: application.quoteCents, currency: "ZAR",
          scope: `${job.title}: ${job.deliverables}`.slice(0, 300), usageRights: job.usageRights,
        },
        ...(brief ? { brief } : { businessId: job.businessId }),
        deadline: job.deadline,
        requirements: job.description,
      }, actor, now);
      bookings.save(booking);
      setApplication(applicationId, "hired", now);
      db.prepare(`UPDATE job_applications SET status = 'declined', updated_at = ?
        WHERE job_id = ? AND id <> ? AND status IN ('submitted', 'shortlisted')`).run(now.toISOString(), job.id, applicationId);
      db.prepare("UPDATE jobs SET status = 'hired', booking_id = ?, updated_at = ? WHERE id = ?")
        .run(booking.id, now.toISOString(), job.id);
      return booking;
    },

    close(actor: Actor, jobId: string, now = new Date()): Job {
      const job = loadJob(jobId);
      if (!isJobManager(actor, job)) throw new JobError("FORBIDDEN", "Only the business that posted the job can close it.");
      if (job.status !== "open") throw new JobError("INVALID_TRANSITION", "This job is already closed.");
      db.prepare("UPDATE jobs SET status = 'closed', updated_at = ? WHERE id = ?").run(now.toISOString(), jobId);
      db.prepare(`UPDATE job_applications SET status = 'declined', updated_at = ?
        WHERE job_id = ? AND status IN ('submitted', 'shortlisted')`).run(now.toISOString(), jobId);
      return loadJob(jobId);
    },

    /**
     * The business invites a creator (usually an AI suggestion) to apply. The
     * creator must be ID-verified with a published Hub; inviting twice is a no-op.
     */
    invite(actor: Actor, jobId: string, handle: unknown, now = new Date()) {
      const job = loadJob(jobId);
      if (!isJobManager(actor, job)) throw new JobError("FORBIDDEN", "Only the business that posted the job can invite creators.");
      if (job.status !== "open") throw new JobError("INVALID_TRANSITION", "This job is no longer open.");
      const row = db.prepare("SELECT user_id FROM creator_profiles WHERE handle = ? AND published = 1").get(String(handle ?? ""));
      if (!row) throw new JobError("NOT_FOUND", "That creator isn't available.");
      const creatorId = String(row.user_id);
      if (!trust.isIdVerified(creatorId)) throw new JobError("VALIDATION", "You can only invite ID-verified creators.");
      db.prepare("INSERT OR IGNORE INTO job_invites (job_id, creator_id, invited_by, created_at) VALUES (?, ?, ?, ?)")
        .run(jobId, creatorId, actor.userId, now.toISOString());
      return { jobId, handle: String(handle) };
    },

    /** Open jobs the creator was invited to and hasn't applied for yet. */
    invitations(actor: Actor): Job[] {
      return db.prepare(`${jobSelect} JOIN job_invites i ON i.job_id = j.id
        WHERE i.creator_id = ? AND j.status = 'open'${notSample}
          AND NOT EXISTS (SELECT 1 FROM job_applications a WHERE a.job_id = j.id AND a.creator_id = i.creator_id AND a.status <> 'withdrawn')
        ORDER BY i.created_at DESC`).all(actor.userId).map(toJob);
    },

    /** A creator's applications, newest first. */
    myApplications(actor: Actor) {
      return db.prepare(`SELECT a.*, j.title, j.status AS job_status, b.name AS business_name FROM job_applications a
        JOIN jobs j ON j.id = a.job_id JOIN businesses b ON b.id = j.business_id
        WHERE a.creator_id = ? ORDER BY a.updated_at DESC`).all(actor.userId)
        .map((row) => ({ ...toApplication(row), jobTitle: String(row.title), jobStatus: String(row.job_status), businessName: String(row.business_name) }));
    },
  };
}

export type Jobs = ReturnType<typeof createJobs>;
