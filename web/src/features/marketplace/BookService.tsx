import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { api, errorMessage } from "../../lib/api.ts";
import { canBook, isManager, useAuth } from "../../lib/auth.tsx";
import { money, todayIso } from "../../lib/format.ts";
import type { BookingView, BriefContent, Draft, PublicHub, TrustStatus } from "../../lib/types.ts";
import { useApi } from "../../lib/useApi.ts";
import { LockIcon } from "../../components/icons.tsx";
import { Button, ErrorState, Field, MoneySummary, Notice, PageLoader, Simulated } from "../../components/ui.tsx";

export function BookService() {
  const { handle = "", serviceId = "" } = useParams();
  const { me } = useAuth();
  const navigate = useNavigate();
  const { data: hub, error, loading } = useApi<PublicHub>(`/public/creators/${encodeURIComponent(handle)}`);
  const manager = isManager(me);
  const { data: drafts } = useApi<Draft<BriefContent>[]>(manager ? "/studio/drafts" : null);
  const { data: trust } = useApi<TrustStatus>(canBook(me) ? "/trust/me" : null);
  const briefs = (drafts ?? []).filter((draft) => draft.kind === "brief" && draft.status === "approved");
  const [deadline, setDeadline] = useState(todayIso(7));
  const [requirements, setRequirements] = useState("");
  const [briefId, setBriefId] = useState("");
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);

  if (loading && !hub) return <PageLoader />;
  if (error) return <div className="container" style={{ padding: 32 }}><ErrorState error={error} /></div>;
  const service = hub?.services.find((entry) => entry.id === serviceId);
  if (!hub || !service) {
    return <div className="container" style={{ padding: 32 }}><Notice tone="warning">That service is no longer available. <Link to={`/c/${handle}`}>Back to the profile</Link></Notice></div>;
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setProblem("");
    try {
      const booking = await api<BookingView>("/bookings", {
        method: "POST", json: { handle, serviceId, deadline, requirements, ...(briefId ? { briefId } : {}) },
      });
      navigate(`/app/bookings/${booking.id}`);
    } catch (failure) {
      setProblem(errorMessage(failure));
      setBusy(false);
    }
  }

  const bookingFee = Math.round(service.priceCents / 10);
  return (
    <div className="container" style={{ maxWidth: 760, padding: "32px 16px 0" }}>
      <Link className="back" to={`/c/${handle}`}>← {hub.displayName}</Link>
      <div className="stack-lg">
        <div>
          <h1>Book {hub.displayName}</h1>
          <p className="muted">{service.title}</p>
        </div>
        {trust && trust.level === 0 && (
          <Notice tone="warning">Creators accept bookings from people they can trust. <Link to="/app/verify">Confirm your email and phone</Link> first; it takes a minute.</Notice>
        )}
        {!canBook(me) ? (
          <Notice tone="warning">
            Bookings are made from a business or individual client account. You're signed in as {me?.displayName}.{" "}
            <Link to="/signup?type=business">Create a business account</Link>
          </Notice>
        ) : (
          <form className="stack-lg" onSubmit={submit}>
            <section className="card stack">
              <h2 style={{ margin: 0 }}>Terms</h2>
              <MoneySummary terms={{ feeCents: service.priceCents, currency: service.currency, scope: service.title, usageRights: service.usageRights, deadline }} />
              <p className="small muted">You get: {service.deliverables}. Both of you see these same terms, and they lock once {hub.displayName} accepts.</p>
            </section>
            <section className="card stack">
              <Field label="Deadline" hint={`${hub.displayName} usually needs ${service.turnaroundDays} days.`}>
                <input className="input" type="date" min={todayIso()} value={deadline} onChange={(e) => setDeadline(e.target.value)} required />
              </Field>
              <Field label="What do you need?" optional hint="Location, times, the look you want, anything the creator should know.">
                <textarea className="textarea" value={requirements} onChange={(e) => setRequirements(e.target.value)} maxLength={2000} />
              </Field>
              {manager && (
                <Field label="Attach a brief" optional hint={briefs.length ? undefined : "Approved briefs from Studio AI appear here."}>
                  <select className="select" value={briefId} onChange={(e) => setBriefId(e.target.value)}>
                    <option value="">No brief</option>
                    {briefs.map((brief) => <option key={brief.id} value={brief.id}>{brief.content.title}</option>)}
                  </select>
                </Field>
              )}
            </section>
            <section className="card stack">
              <div className="row-between"><h2 style={{ margin: 0 }}>Payment</h2><Simulated /></div>
              <div className="ledger">
                <div><span>Creator's fee</span><span>{money(service.priceCents)}</span></div>
                <div><span className="muted">Booking fee (10%)</span><span>{money(bookingFee)}</span></div>
                <div className="total"><span>Total</span><span>{money(service.priceCents + bookingFee)}</span></div>
              </div>
              <p className="small muted row" style={{ gap: 6 }}><LockIcon width={16} />The payment is secured when the creator accepts, and released when you approve the work. In this MVP no real money moves.</p>
            </section>
            {problem && <Notice tone="error">{problem}</Notice>}
            <Button type="submit" variant="primary" loading={busy} block>Send booking request</Button>
          </form>
        )}
      </div>
    </div>
  );
}
