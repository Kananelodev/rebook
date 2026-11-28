import { useState } from "react";
import { Link } from "react-router";
import { canBook, useAuth } from "../../lib/auth.tsx";
import { date, money } from "../../lib/format.ts";
import type { BookingSummary } from "../../lib/types.ts";
import { useApi } from "../../lib/useApi.ts";
import { BriefcaseIcon } from "../../components/icons.tsx";
import { EmptyState, ErrorState, PageHead, PageLoader, StatusChip } from "../../components/ui.tsx";

export function BookingsPage() {
  const { me } = useAuth();
  const { data, error, loading, reload } = useApi<BookingSummary[]>("/bookings");
  const [tab, setTab] = useState<"active" | "done">("active");
  if (loading && !data) return <PageLoader />;
  const shown = (data ?? []).filter((booking) => (booking.status === "approved") === (tab === "done"));
  return (
    <>
      <PageHead title="Bookings" sub={canBook(me) ? "Creators you've booked." : "Jobs clients have booked with you."}
        actions={canBook(me) && <Link className="btn btn-primary btn-sm" to="/creators">Find a creator</Link>} />
      {error && <ErrorState error={error} retry={reload} />}
      <div className="tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === "active"} onClick={() => setTab("active")}>In progress</button>
        <button type="button" role="tab" aria-selected={tab === "done"} onClick={() => setTab("done")}>Completed</button>
      </div>
      <div className="card">
        {shown.length === 0 ? (
          <EmptyState icon={<BriefcaseIcon />} title={tab === "active" ? "No bookings in progress" : "No completed bookings yet"}>
            {canBook(me) ? "Find a creator and book a service from their page." : "Share your Creator Hub link so clients can book you."}
          </EmptyState>
        ) : <BookingList bookings={shown} />}
      </div>
    </>
  );
}

export function BookingList({ bookings }: { bookings: BookingSummary[] }) {
  return (
    <ul className="list">
      {bookings.map((booking) => (
        <li key={booking.id}>
          <Link className="list-link" to={`/app/bookings/${booking.id}`}>
            <span className="grow">
              <span className="strong">{booking.title}</span><br />
              <span className="small muted">{booking.viewerRole === "creator" ? "For" : "With"} {booking.counterpart} · due {date(booking.deadline)}</span>
            </span>
            <span className="stack-sm" style={{ alignItems: "flex-end", gap: 4 }}>
              <span className="strong small">{money(booking.feeCents, booking.currency)}</span>
              <StatusChip status={booking.status} />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
