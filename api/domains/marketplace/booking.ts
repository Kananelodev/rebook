/**
 * Booking domain (D6): terms, delivery and approval.
 *
 * Framework-free on purpose: routes (api/routes) call these functions and map
 * BookingError codes to HTTP statuses. All functions are pure and return new
 * objects; the caller persists the result.
 *
 * State machine:
 *   requested → accepted → delivered → approved
 *                              ↓   ↑
 *                     changes_requested
 */

export type BookingStatus =
  | "requested"
  | "accepted"
  | "delivered"
  | "changes_requested"
  | "approved";

export type Role = "learner" | "creator" | "client" | "manager" | "cashier";

/** Minimal view of an authenticated user. Full model is owned by D2 (accounts). */
export interface Actor {
  userId: string;
  roles?: ReadonlyArray<string>;
  memberships: ReadonlyArray<{ businessId: string; role: string }>;
}

/** What D4 (creator storefront) provides. */
export interface OfferRef {
  id: string;
  creatorId: string;
  feeCents: number;
  currency: string;
  scope: string;
  usageRights: string;
}

/** What D5 (Studio AI brief) provides. */
export interface BriefRef {
  id: string;
  businessId: string;
  status: "draft" | "approved";
}

export interface BookingTerms {
  readonly feeCents: number;
  readonly currency: string;
  readonly scope: string;
  readonly usageRights: string;
  /** ISO 8601 date (YYYY-MM-DD). */
  readonly deadline: string;
}

export interface Deliverable {
  readonly id: string;
  /** Storage key or URL from the storage adapter. */
  readonly fileRef: string;
  readonly note?: string;
  readonly submittedAt: string;
  readonly mentorApproval?: MentorApproval;
}

export interface HistoryEntry {
  readonly from: BookingStatus | null;
  readonly to: BookingStatus;
  readonly by: string;
  readonly at: string;
  readonly note?: string;
}

interface MentorApproval {
  readonly by: string;
  readonly at: string;
}

interface Mentorship {
  readonly mentorId: string;
  readonly planApproval?: MentorApproval;
  readonly workApproval?: MentorApproval & { readonly fileRef: string };
}

/** Simulated: no money moves. Real holds belong to the payments provider (P4). */
export interface PaymentHold {
  readonly status: "secured";
  readonly simulated: true;
  readonly at: string;
}

export interface Booking {
  readonly id: string;
  readonly offerId: string;
  readonly briefId?: string;
  readonly creatorId: string;
  /** Set when a business books; otherwise clientId is set. */
  readonly businessId?: string;
  readonly clientId?: string;
  readonly requirements?: string;
  readonly payment?: PaymentHold;
  readonly status: BookingStatus;
  readonly mentorship?: Mentorship;
  readonly terms: BookingTerms;
  readonly deliverables: ReadonlyArray<Deliverable>;
  readonly history: ReadonlyArray<HistoryEntry>;
}

export type BookingErrorCode =
  | "FORBIDDEN" // 403
  | "INVALID_TRANSITION" // 409
  | "TERMS_LOCKED" // 409
  | "VALIDATION"; // 422

export class BookingError extends Error {
  constructor(
    readonly code: BookingErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "BookingError";
  }
}

/** Allowed transitions. Anything not listed is rejected. */
const TRANSITIONS: Record<BookingStatus, ReadonlyArray<BookingStatus>> = {
  requested: ["accepted"],
  accepted: ["delivered"],
  delivered: ["approved", "changes_requested"],
  changes_requested: ["delivered"],
  approved: [],
};

export function canTransition(from: BookingStatus, to: BookingStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

// ---------------------------------------------------------------------------
// Permission helpers

export function isManagerOf(actor: Actor, businessId: string | undefined): boolean {
  return businessId !== undefined && actor.memberships.some(
    (m) => m.businessId === businessId && m.role === "manager",
  );
}

function isCreatorOf(actor: Actor, booking: Booking): boolean {
  return actor.userId === booking.creatorId;
}

/** The side that booked: the business's manager, or the individual client. */
export function isRequester(actor: Actor, booking: Booking): boolean {
  return booking.businessId !== undefined
    ? isManagerOf(actor, booking.businessId)
    : booking.clientId !== undefined && booking.clientId === actor.userId;
}

export function isParty(actor: Actor, booking: Booking): boolean {
  return isCreatorOf(actor, booking) || isRequester(actor, booking);
}

// ---------------------------------------------------------------------------
// Validation

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function validateTerms(terms: BookingTerms, now: Date): BookingTerms {
  if (!Number.isInteger(terms.feeCents) || terms.feeCents <= 0) {
    throw new BookingError("VALIDATION", "Fee must be a positive whole number of cents.");
  }
  if (!terms.currency.trim()) {
    throw new BookingError("VALIDATION", "Currency is required.");
  }
  if (!terms.scope.trim()) {
    throw new BookingError("VALIDATION", "Scope is required.");
  }
  if (!terms.usageRights.trim()) {
    throw new BookingError("VALIDATION", "Usage rights are required.");
  }
  if (!ISO_DATE.test(terms.deadline) || Number.isNaN(Date.parse(terms.deadline))) {
    throw new BookingError("VALIDATION", "Deadline must be a date in YYYY-MM-DD format.");
  }
  const today = now.toISOString().slice(0, 10);
  if (terms.deadline < today) {
    throw new BookingError("VALIDATION", "Deadline cannot be in the past.");
  }
  return Object.freeze({ ...terms });
}

function transition(
  booking: Booking,
  to: BookingStatus,
  actor: Actor,
  now: Date,
  extra: Partial<Pick<Booking, "deliverables">> = {},
  note?: string,
): Booking {
  if (!canTransition(booking.status, to)) {
    throw new BookingError(
      "INVALID_TRANSITION",
      `Cannot move a booking from "${booking.status}" to "${to}".`,
    );
  }
  const entry: HistoryEntry = {
    from: booking.status,
    to,
    by: actor.userId,
    at: now.toISOString(),
    ...(note ? { note } : {}),
  };
  return { ...booking, ...extra, status: to, history: [...booking.history, entry] };
}

// ---------------------------------------------------------------------------
// Commands

export interface RequestBookingInput {
  id: string;
  offer: OfferRef;
  /** Optional approved brief (D5). When present, it decides the booking business. */
  brief?: BriefRef;
  /** The booking business when there is no brief. Omit for an individual client. */
  businessId?: string;
  deadline: string;
  /** What the requester needs, in their words. */
  requirements?: string;
  /** Optional mentor assigned by the server for a mentored booking. */
  mentorId?: string;
}

/** A business manager or an individual client books a creator's offer. */
export function requestBooking(
  input: RequestBookingInput,
  actor: Actor,
  now: Date = new Date(),
): Booking {
  const { offer, brief, mentorId } = input;
  const businessId = brief?.businessId ?? input.businessId;
  if (businessId !== undefined) {
    if (!isManagerOf(actor, businessId)) {
      throw new BookingError("FORBIDDEN", "Only a manager of the brief's business can book.");
    }
  } else if (!actor.roles?.includes("client")) {
    throw new BookingError("FORBIDDEN", "Sign in as a business or a client to book.");
  }
  if (brief && brief.status !== "approved") {
    throw new BookingError("VALIDATION", "The brief must be approved before booking.");
  }
  const requirements = input.requirements?.trim();
  if (requirements && requirements.length > 2000) {
    throw new BookingError("VALIDATION", "Keep the requirements under 2000 characters.");
  }
  if (offer.creatorId === actor.userId) {
    throw new BookingError("VALIDATION", "A creator cannot book their own offer.");
  }
  if (mentorId !== undefined &&
      (!mentorId.trim() || mentorId === offer.creatorId || mentorId === actor.userId)) {
    throw new BookingError("VALIDATION", "Assign a different account as mentor.");
  }
  const terms = validateTerms(
    {
      feeCents: offer.feeCents,
      currency: offer.currency,
      scope: offer.scope,
      usageRights: offer.usageRights,
      deadline: input.deadline,
    },
    now,
  );
  return {
    id: input.id,
    offerId: offer.id,
    ...(brief ? { briefId: brief.id } : {}),
    creatorId: offer.creatorId,
    ...(businessId !== undefined ? { businessId } : { clientId: actor.userId }),
    ...(requirements ? { requirements } : {}),
    status: "requested",
    ...(mentorId === undefined ? {} : { mentorship: { mentorId } }),
    terms,
    deliverables: [],
    history: [{ from: null, to: "requested", by: actor.userId, at: now.toISOString() }],
  };
}

/** Either party may adjust terms while the booking is still "requested". */
export function updateTerms(
  booking: Booking,
  patch: Partial<BookingTerms>,
  actor: Actor,
  now: Date = new Date(),
): Booking {
  if (!isParty(actor, booking)) {
    throw new BookingError("FORBIDDEN", "Only the creator or the requester can edit terms.");
  }
  if (booking.status !== "requested") {
    throw new BookingError("TERMS_LOCKED", "Terms are locked once the creator accepts.");
  }
  return { ...booking, terms: validateTerms({ ...booking.terms, ...patch }, now) };
}

/** Creator accepts; terms lock and the (simulated) payment is secured before work starts. */
export function acceptBooking(booking: Booking, actor: Actor, now: Date = new Date()): Booking {
  if (!isCreatorOf(actor, booking)) {
    throw new BookingError("FORBIDDEN", "Only the booked creator can accept.");
  }
  const accepted = transition(booking, "accepted", actor, now);
  return { ...accepted, payment: { status: "secured", simulated: true, at: now.toISOString() } };
}

function assignedMentorship(booking: Booking, actor: Actor): Mentorship {
  if (!booking.mentorship || booking.mentorship.mentorId !== actor.userId ||
      isParty(actor, booking)) {
    throw new BookingError("FORBIDDEN", "Only the assigned mentor can review this work.");
  }
  return booking.mentorship;
}

export function approveShootPlan(
  booking: Booking,
  actor: Actor,
  now: Date = new Date(),
): Booking {
  const mentorship = assignedMentorship(booking, actor);
  if (booking.status !== "accepted") {
    throw new BookingError("INVALID_TRANSITION", "Accept the booking before reviewing the shoot plan.");
  }
  if (mentorship.planApproval) return booking;
  return {
    ...booking,
    mentorship: { ...mentorship, planApproval: { by: actor.userId, at: now.toISOString() } },
  };
}

export function approveWorkForDelivery(
  booking: Booking,
  fileRef: string,
  actor: Actor,
  now: Date = new Date(),
): Booking {
  const mentorship = assignedMentorship(booking, actor);
  if (!mentorship.planApproval ||
      (booking.status !== "accepted" && booking.status !== "changes_requested")) {
    throw new BookingError("INVALID_TRANSITION", "Complete the shoot plan review before reviewing work.");
  }
  if (!fileRef.trim()) throw new BookingError("VALIDATION", "A reviewed file is required.");
  return {
    ...booking,
    mentorship: {
      ...mentorship,
      workApproval: { by: actor.userId, at: now.toISOString(), fileRef },
    },
  };
}

export interface DeliverInput {
  id: string;
  fileRef: string;
  note?: string;
}

/** Only the creator can deliver, from "accepted" or "changes_requested". */
export function deliver(
  booking: Booking,
  input: DeliverInput,
  actor: Actor,
  now: Date = new Date(),
): Booking {
  if (!isCreatorOf(actor, booking)) {
    throw new BookingError("FORBIDDEN", "Only the booked creator can deliver work.");
  }
  if (!input.fileRef.trim()) {
    throw new BookingError("VALIDATION", "A deliverable file is required.");
  }
  if (booking.mentorship &&
      (!booking.mentorship.planApproval || booking.mentorship.workApproval?.fileRef !== input.fileRef)) {
    throw new BookingError("INVALID_TRANSITION", "The mentor must review this file before delivery.");
  }
  const deliverable: Deliverable = {
    id: input.id,
    fileRef: input.fileRef,
    submittedAt: now.toISOString(),
    ...(booking.mentorship?.workApproval ? {
      mentorApproval: {
        by: booking.mentorship.workApproval.by,
        at: booking.mentorship.workApproval.at,
      },
    } : {}),
    ...(input.note ? { note: input.note } : {}),
  };
  return transition(booking, "delivered", actor, now, {
    deliverables: [...booking.deliverables, deliverable],
  });
}

/** Only the requester (the business's manager or the client) can approve a delivered booking. */
export function approve(booking: Booking, actor: Actor, now: Date = new Date()): Booking {
  if (!isRequester(actor, booking)) {
    throw new BookingError("FORBIDDEN", "Only the booking business's manager can approve.");
  }
  return transition(booking, "approved", actor, now);
}

/** Manager sends a delivered booking back with a required note. */
export function requestChanges(
  booking: Booking,
  note: string,
  actor: Actor,
  now: Date = new Date(),
): Booking {
  if (!isRequester(actor, booking)) {
    throw new BookingError("FORBIDDEN", "Only the booking business's manager can request changes.");
  }
  if (!note.trim()) {
    throw new BookingError("VALIDATION", "Say what needs to change.");
  }
  const revised = transition(booking, "changes_requested", actor, now, {}, note.trim());
  if (!revised.mentorship) return revised;
  const { mentorId, planApproval } = revised.mentorship;
  return { ...revised, mentorship: { mentorId, planApproval } };
}

// ---------------------------------------------------------------------------
// Queries

export interface TermsView {
  bookingId: string;
  status: BookingStatus;
  locked: boolean;
  mentorId?: string;
  payment?: PaymentHold;
  terms: BookingTerms;
}

/**
 * The single terms view shown to both the creator and the business, so both
 * sides always see identical fee, scope, usage rights and deadline.
 */
export function viewTerms(booking: Booking, actor: Actor): TermsView {
  if (!isParty(actor, booking)) {
    throw new BookingError("FORBIDDEN", "Only the creator or the booking business can view these terms.");
  }
  return {
    bookingId: booking.id,
    status: booking.status,
    locked: booking.status !== "requested",
    terms: booking.terms,
    ...(booking.payment ? { payment: booking.payment } : {}),
    ...(booking.mentorship ? { mentorId: booking.mentorship.mentorId } : {}),
  };
}
