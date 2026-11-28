/**
 * Reviews: after a booking is approved, the requester rates the creator once
 * (1–5 and a short comment), and the creator may reply once. Reviews are the
 * marketplace's track record: they show on the Hub and feed search and matching.
 */
import type { Db } from "../../adapters/db.ts";
import type { Actor } from "../accounts/accounts.ts";
import { type Booking, isRequester } from "./booking.ts";

type ErrorCode = "VALIDATION" | "FORBIDDEN" | "CONFLICT" | "INVALID_TRANSITION";

export class ReviewError extends Error {
  readonly code: ErrorCode;

  constructor(code: ErrorCode, message: string) {
    super(message);
    this.name = "ReviewError";
    this.code = code;
  }
}

function comment(value: unknown, max: number, required = false): string {
  const text = typeof value === "string" ? value.trim() : "";
  if (required && !text) throw new ReviewError("VALIDATION", "Write a reply.");
  if (text.length > max || /[\x00-\x09\x0b\x0c\x0e-\x1f\x7f]/u.test(text)) {
    throw new ReviewError("VALIDATION", `Keep it under ${max} characters.`);
  }
  return text;
}

const toReview = (row: Record<string, unknown>) => ({
  bookingId: String(row.booking_id),
  rating: Number(row.rating),
  comment: String(row.comment),
  reply: row.reply ? String(row.reply) : undefined,
  reviewerName: row.reviewer_name ? String(row.reviewer_name) : undefined,
  createdAt: String(row.created_at),
});

export type Review = ReturnType<typeof toReview>;

export function createReviews(db: Db) {
  return {
    forBooking(bookingId: string): Review | null {
      const row = db.prepare("SELECT * FROM reviews WHERE booking_id = ?").get(bookingId);
      return row ? toReview(row) : null;
    },

    leave(actor: Actor, booking: Booking, input: Record<string, unknown>, now = new Date()): Review {
      if (!isRequester(actor, booking)) throw new ReviewError("FORBIDDEN", "Only the client who booked can review this job.");
      if (booking.status !== "approved") throw new ReviewError("INVALID_TRANSITION", "You can review once you've approved the work.");
      if (db.prepare("SELECT 1 FROM reviews WHERE booking_id = ?").get(booking.id)) {
        throw new ReviewError("CONFLICT", "You've already reviewed this job.");
      }
      const rating = input.rating;
      if (!Number.isInteger(rating) || (rating as number) < 1 || (rating as number) > 5) {
        throw new ReviewError("VALIDATION", "Choose a rating from 1 to 5 stars.");
      }
      db.prepare(`INSERT INTO reviews (booking_id, creator_id, reviewer_id, rating, comment, created_at)
        VALUES (?, ?, ?, ?, ?, ?)`).run(booking.id, booking.creatorId, actor.userId, rating as number,
        comment(input.comment, 600), now.toISOString());
      return this.forBooking(booking.id)!;
    },

    reply(actor: Actor, booking: Booking, text: unknown, now = new Date()): Review {
      if (actor.userId !== booking.creatorId) throw new ReviewError("FORBIDDEN", "Only the creator can reply.");
      const review = this.forBooking(booking.id);
      if (!review) throw new ReviewError("INVALID_TRANSITION", "There's no review to reply to yet.");
      if (review.reply) throw new ReviewError("CONFLICT", "You've already replied.");
      db.prepare("UPDATE reviews SET reply = ?, replied_at = ? WHERE booking_id = ?")
        .run(comment(text, 400, true), now.toISOString(), booking.id);
      return this.forBooking(booking.id)!;
    },

    /** Average rating and recent reviews for a creator's public page. */
    summary(creatorId: string, limit = 5) {
      const stats = db.prepare("SELECT COUNT(*) AS n, AVG(rating) AS avg FROM reviews WHERE creator_id = ?").get(creatorId)!;
      const recent = db.prepare(`SELECT r.*, COALESCE(b.name, u.display_name) AS reviewer_name FROM reviews r
        JOIN bookings k ON k.id = r.booking_id JOIN users u ON u.id = r.reviewer_id
        LEFT JOIN businesses b ON b.id = k.business_id
        WHERE r.creator_id = ? ORDER BY r.created_at DESC LIMIT ?`).all(creatorId, limit).map(toReview);
      const count = Number(stats.n);
      return { count, average: count ? Math.round(Number(stats.avg) * 10) / 10 : null, recent };
    },
  };
}

export type Reviews = ReturnType<typeof createReviews>;
