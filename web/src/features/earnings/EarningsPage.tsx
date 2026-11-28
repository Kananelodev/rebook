import { useState } from "react";
import { Link } from "react-router";
import { downloadFile, errorMessage } from "../../lib/api.ts";
import { isCreator } from "../../lib/auth.tsx";
import { date, money } from "../../lib/format.ts";
import { useApi } from "../../lib/useApi.ts";
import { RoleGate } from "../../components/layout.tsx";
import { DownloadIcon, WalletIcon } from "../../components/icons.tsx";
import { Button, EmptyState, ErrorState, PageHead, PageLoader, Simulated, useToast } from "../../components/ui.tsx";

interface Earnings {
  status: "simulated";
  jobs: {
    bookingId: string; project: string; approvedAt: string; currency: string;
    agreedFeeCents: number; creatorFeeCents: number; mentorShareCents: number; creatorNetCents: number;
    campaignBonusNetCents: number;
  }[];
  totals: { currency: string; jobCount: number; agreedFeeCents: number; creatorFeeCents: number; mentorShareCents: number; creatorNetCents: number }[];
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
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  if (loading && !data) return <PageLoader />;
  const total = data?.totals.find((entry) => entry.currency === "ZAR") ?? data?.totals[0];
  return (
    <>
      <PageHead title="Earnings" sub="Every approved job, what you earned from it, and when."
        actions={data && data.jobs.length > 0 && (
          <Button loading={busy} onClick={async () => {
            setBusy(true);
            try {
              await downloadFile("/earnings.csv", "rebook-simulated-earnings.csv");
            } catch (failure) {
              toast(errorMessage(failure), "error");
            } finally {
              setBusy(false);
            }
          }}><DownloadIcon />Export CSV</Button>
        )} />
      {error && <ErrorState error={error} retry={reload} />}
      {data && (
        <div className="stack-lg">
          <div className="grid-3">
            <div className="card stat"><span className="caption">TOTAL PAYOUT <Simulated /></span><span className="value">{money(total?.creatorNetCents ?? 0)}</span></div>
            <div className="card stat"><span className="caption">AGREED FEES</span><span className="value">{money(total?.agreedFeeCents ?? 0)}</span></div>
            <div className="card stat"><span className="caption">COMPLETED JOBS</span><span className="value">{total?.jobCount ?? 0}</span></div>
          </div>
          <section className="card" aria-labelledby="jobs-heading">
            <div className="row-between" style={{ marginBottom: 12 }}>
              <h2 id="jobs-heading" style={{ margin: 0 }}>Jobs</h2>
              <Simulated />
            </div>
            {data.jobs.length === 0 ? (
              <EmptyState icon={<WalletIcon />} title="No earnings yet" action={<Link className="btn btn-secondary" to="/app/hub">Finish your Creator Hub</Link>}>
                When a client approves your work, the job and your payout appear here.
              </EmptyState>
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead>
                    <tr><th>Project</th><th>Approved</th><th className="num">Fee</th><th className="num">Platform fee</th><th className="num">Mentor</th><th className="num">Payout</th></tr>
                  </thead>
                  <tbody>
                    {data.jobs.map((job) => (
                      <tr key={job.bookingId}>
                        <td><Link to={`/app/bookings/${job.bookingId}`}>{job.project}</Link></td>
                        <td>{date(job.approvedAt)}</td>
                        <td className="num">{money(job.agreedFeeCents, job.currency)}</td>
                        <td className="num">−{money(job.creatorFeeCents, job.currency)}</td>
                        <td className="num">{job.mentorShareCents ? `−${money(job.mentorShareCents, job.currency)}` : "—"}</td>
                        <td className="num strong">{money(job.creatorNetCents, job.currency)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
          <p className="subtle">Fee − 10% platform fee (− mentor share on mentored jobs) = payout. All figures are simulated; no real money moves in this MVP.</p>
        </div>
      )}
    </>
  );
}
