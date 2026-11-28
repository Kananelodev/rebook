import { Link } from "react-router";
import { date, money } from "../../lib/format.ts";
import { useApi } from "../../lib/useApi.ts";
import { WalletIcon } from "../../components/icons.tsx";
import { EmptyState, ErrorState, PageHead, PageLoader, Simulated } from "../../components/ui.tsx";

interface Payments {
  jobs: { bookingId: string; project: string; approvedAt: string; currency: string; agreedFeeCents: number; bookingFeeCents: number; bonusSpendCents: number; simulatedChargeCents: number }[];
  totals: { currency: string; jobCount: number; simulatedChargeCents: number }[];
}

export function PaymentsPage() {
  const { data, error, loading, reload } = useApi<Payments>("/payments");
  if (loading && !data) return <PageLoader />;
  const total = data?.totals[0];
  return (
    <>
      <PageHead title="Payments" sub="What you've paid for approved work." />
      {error && <ErrorState error={error} retry={reload} />}
      {data && (
        <div className="stack-lg">
          <div className="grid-2">
            <div className="card stat"><span className="caption">TOTAL PAID <Simulated /></span><span className="value">{money(total?.simulatedChargeCents ?? 0)}</span></div>
            <div className="card stat"><span className="caption">APPROVED BOOKINGS</span><span className="value">{total?.jobCount ?? 0}</span></div>
          </div>
          <section className="card">
            {data.jobs.length === 0 ? (
              <EmptyState icon={<WalletIcon />} title="No payments yet" action={<Link className="btn btn-secondary" to="/creators">Find a creator</Link>}>
                Payments appear here once you approve a creator's work.
              </EmptyState>
            ) : (
              <div className="table-wrap">
                <table className="table">
                  <thead><tr><th>Booking</th><th>Approved</th><th className="num">Creator fee</th><th className="num">Booking fee</th><th className="num">Total</th></tr></thead>
                  <tbody>
                    {data.jobs.map((job) => (
                      <tr key={job.bookingId}>
                        <td><Link to={`/app/bookings/${job.bookingId}`}>{job.project}</Link></td>
                        <td>{date(job.approvedAt)}</td>
                        <td className="num">{money(job.agreedFeeCents, job.currency)}</td>
                        <td className="num">{money(job.bookingFeeCents + job.bonusSpendCents, job.currency)}</td>
                        <td className="num strong">{money(job.simulatedChargeCents, job.currency)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
          <p className="subtle">Simulated. No real money has moved.</p>
        </div>
      )}
    </>
  );
}
