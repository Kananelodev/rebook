import { useState } from "react";
import { Link } from "react-router";
import { downloadFile, errorMessage } from "../../lib/api.ts";
import { isCreator } from "../../lib/auth.tsx";
import { date, money } from "../../lib/format.ts";
import type { BookingSummary } from "../../lib/types.ts";
import { useApi } from "../../lib/useApi.ts";
import { RoleGate } from "../../components/layout.tsx";
import { WalletIcon } from "../../components/icons.tsx";
import { Button, EmptyState, ErrorState, PageLoader, Simulated, useToast } from "../../components/ui.tsx";
import { Sparkle } from "../../components/brand.tsx";

interface Job {
  bookingId: string; project: string; approvedAt: string; currency: string;
  agreedFeeCents: number; creatorFeeCents: number; mentorShareCents: number; creatorNetCents: number;
}
interface Earnings {
  status: "simulated";
  jobs: Job[];
  totals: { currency: string; jobCount: number; agreedFeeCents: number; creatorNetCents: number }[];
}

const monthKey = (iso: string) => iso.slice(0, 7);

/** Payout per month for the last six months, oldest first. */
function lastSixMonths(jobs: Job[]) {
  const now = new Date();
  return Array.from({ length: 6 }, (_, index) => {
    const day = new Date(now.getFullYear(), now.getMonth() - (5 - index), 1);
    const key = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}`;
    return {
      key,
      label: day.toLocaleDateString("en-ZA", { month: "short" }).toUpperCase(),
      cents: jobs.filter((job) => monthKey(job.approvedAt) === key).reduce((sum, job) => sum + job.creatorNetCents, 0),
    };
  });
}

export function EarningsPage() {
  return (
    <RoleGate allow={isCreator} message="Earnings are shown to creator accounts.">
      <EarningsView />
    </RoleGate>
  );
}

function EarningsView() {
  const { data, error, loading, reload } = useApi<Earnings>("/earnings");
  const { data: bookings } = useApi<BookingSummary[]>("/bookings");
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  if (loading && !data) return <PageLoader />;
  if (error && !data) return <ErrorState error={error} retry={reload} />;
  if (!data) return null;

  const total = data.totals.find((entry) => entry.currency === "ZAR") ?? data.totals[0];
  const months = lastSixMonths(data.jobs);
  const peak = Math.max(1, ...months.map((month) => month.cents));
  const held = (bookings ?? []).filter((booking) =>
    booking.viewerRole === "creator" && ["accepted", "delivered", "changes_requested"].includes(booking.status));
  const jobCount = total?.jobCount ?? 0;

  return (
    <div className="stack-lg">
      <div className="row-between">
        <h1 className="poster" style={{ fontSize: "var(--fs-headline)" }}>Earnings</h1>
        <Simulated />
      </div>

      <section className="tile tile-wine" style={{ position: "relative", overflow: "hidden", padding: "20px 18px 16px" }} aria-label="Total payout">
        <Sparkle size={34} color="var(--sky)" style={{ position: "absolute", right: 18, top: 16 }} />
        <p className="meta">All time · paid out</p>
        <p className="poster" style={{ fontSize: "var(--fs-page-poster)", marginTop: 6, textTransform: "none" }}>{money(total?.creatorNetCents ?? 0)}</p>
        <p className="serif-lg" style={{ marginTop: 6 }}>
          {jobCount === 0 ? "your first job will show up here" : `${jobCount} job${jobCount === 1 ? "" : "s"}, all on record`}
        </p>
        <div className="bars" aria-hidden="true">
          {months.map((month, index) => (
            <span key={month.key} className={index === months.length - 1 ? "now" : ""} style={{ height: `${Math.max(5, (month.cents / peak) * 100)}%` }} />
          ))}
        </div>
        <div className="row-between meta" style={{ marginTop: 6 }}><span>{months[0]!.label}</span><span>{months.at(-1)!.label}</span></div>
        <p className="sr-only">Payout by month: {months.map((month) => `${month.label} ${money(month.cents)}`).join(", ")}.</p>
      </section>

      <p className="bubble bubble-ink" style={{ maxWidth: "none", fontSize: "var(--fs-small)" }}>
        "Paid in cash, no record"? <span className="serif">not anymore.</span>
      </p>

      <section aria-labelledby="jobs-heading">
        <div className="row-between">
          <h2 id="jobs-heading" style={{ fontSize: "var(--fs-body)" }}>Recent jobs</h2>
          <span className="meta muted">via connect</span>
        </div>
        {data.jobs.length === 0 && held.length === 0 ? (
          <div className="card" style={{ marginTop: 12 }}>
            <EmptyState icon={<WalletIcon />} title="No earnings yet" action={<Link className="btn btn-secondary" to="/app/hub">Finish your Creator Hub</Link>}>
              When a client approves your work, the job and your payout appear here.
            </EmptyState>
          </div>
        ) : (
          <div style={{ marginTop: 4 }}>
            {held.map((booking) => (
              <Link key={booking.id} to={`/app/bookings/${booking.id}`} className="job-row">
                <div><p className="strong">{booking.counterpart}</p><p className="small muted">{booking.title} · due {date(booking.deadline)}</p></div>
                <div><p className="amount">{money(booking.feeCents, booking.currency)}</p><p className="state" style={{ color: "var(--wine)", textAlign: "right" }}>Held until approval</p></div>
              </Link>
            ))}
            {data.jobs.map((job) => (
              <Link key={job.bookingId} to={`/app/bookings/${job.bookingId}`} className="job-row">
                <div>
                  <p className="strong">{job.project}</p>
                  <p className="small muted">
                    {date(job.approvedAt)} · {money(job.agreedFeeCents, job.currency)} − {money(job.creatorFeeCents, job.currency)} fee
                    {job.mentorShareCents ? ` − ${money(job.mentorShareCents, job.currency)} mentor` : ""}
                  </p>
                </div>
                <div><p className="amount">{money(job.creatorNetCents, job.currency)}</p><p className="state" style={{ color: "var(--ok)", textAlign: "right" }}>Paid</p></div>
              </Link>
            ))}
          </div>
        )}
        <p className="subtle" style={{ marginTop: 10, lineHeight: 1.45 }}>
          Payout = fee − 10% platform fee (− mentor share on mentored jobs). "Held until approval" means the client's payment is secured and releases when they approve. All amounts are simulated in this version.
        </p>
      </section>

      {data.jobs.length > 0 && (
        <Button variant="primary" block loading={busy} onClick={async () => {
          setBusy(true);
          try {
            await downloadFile("/earnings.csv", "rebook-simulated-earnings.csv");
          } catch (failure) {
            toast(errorMessage(failure), "error");
          } finally {
            setBusy(false);
          }
        }}>Export income statement (CSV)</Button>
      )}
    </div>
  );
}
