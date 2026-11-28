import type { Db } from "../../adapters/db.ts";
import type { Actor, Booking } from "./booking.ts";

/** Persists domain Bookings as JSON documents with indexed columns for lookups. */
export function createBookingStore(db: Db) {
  const parse = (row: Record<string, unknown> | undefined): Booking | undefined =>
    row ? JSON.parse(String(row.doc)) : undefined;

  return {
    save(booking: Booking, serviceId?: string): Booking {
      const now = new Date().toISOString();
      db.prepare(`INSERT INTO bookings (id, creator_id, business_id, client_id, service_id, status, doc, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET status = excluded.status, doc = excluded.doc, updated_at = excluded.updated_at`)
        .run(booking.id, booking.creatorId, booking.businessId ?? null, booking.clientId ?? null,
          serviceId ?? null, booking.status, JSON.stringify(booking), now, now);
      return booking;
    },

    get(id: string): Booking | undefined {
      return parse(db.prepare("SELECT doc FROM bookings WHERE id = ?").get(id));
    },

    serviceId(id: string): string | undefined {
      const row = db.prepare("SELECT service_id FROM bookings WHERE id = ?").get(id);
      return row?.service_id ? String(row.service_id) : undefined;
    },

    forCreator(creatorId: string): Booking[] {
      return db.prepare("SELECT doc FROM bookings WHERE creator_id = ? ORDER BY updated_at DESC")
        .all(creatorId).map((row) => parse(row)!);
    },

    /** Bookings this actor made: as a business manager or as a client. */
    forRequester(actor: Actor): Booking[] {
      const businessIds = actor.memberships.filter((m) => m.role === "manager").map((m) => m.businessId);
      const placeholders = businessIds.map(() => "?").join(",");
      return db.prepare(`SELECT doc FROM bookings WHERE client_id = ?
        ${businessIds.length ? `OR business_id IN (${placeholders})` : ""} ORDER BY updated_at DESC`)
        .all(actor.userId, ...businessIds).map((row) => parse(row)!);
    },
  };
}

export type BookingStore = ReturnType<typeof createBookingStore>;
