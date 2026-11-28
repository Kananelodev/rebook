import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { api, errorMessage } from "../../lib/api.ts";
import { categoryLabel } from "../../lib/catalog.ts";
import { date, money, parseRand } from "../../lib/format.ts";
import type { Applicant, HubOwnView, JobView, TrustStatus } from "../../lib/types.ts";
import { useApi } from "../../lib/useApi.ts";
import { ClockIcon, MapPinIcon } from "../../components/icons.tsx";
import {
  Button, EmptyState, ErrorState, Field, Modal, Notice, PageHead, PageLoader, Rating, StatusChip, useToast, VerifiedBadge,
} from "../../components/ui.tsx";
import { applicationLabel, applicationTone } from "./JobsPage.tsx";
import { Suggestions } from "../matching/Suggestions.tsx";

export function JobDetail() {
  const { id = "" } = useParams();
  const { data, error, loading, reload } = useApi<JobView>(`/jobs/${id}`);
  if (loading && !data) return <PageLoader />;
  if (error && !data) return <ErrorState error={error} retry={reload} />;
  if (!data) return null;
  const { job } = data;
  const business = data.viewerRole === "business";

  return (
    <>
      <PageHead back={{ to: "/app/jobs", label: "Jobs" }} title={job.title}
        sub={<span className="row" style={{ gap: 8 }}>
          {job.businessName}
          {job.status !== "open" && <StatusChip status={job.status === "hired" ? "approved" : "changes_requested"} label={job.status === "hired" ? "Hired" : "Closed"} />}
        </span>} />
      <div className="stack-lg">
        <section className="card stack" aria-labelledby="job-heading">
          <div className="row-between" style={{ alignItems: "flex-start" }}>
            <h2 id="job-heading" style={{ margin: 0 }}>The job</h2>
            <span className="stack-sm" style={{ alignItems: "flex-end", gap: 0 }}>
              <span className="caption">BUDGET</span>
              <span className="strong" style={{ fontSize: "var(--fs-title)", fontVariantNumeric: "tabular-nums" }}>{money(job.budgetCents)}</span>
            </span>
          </div>
          <span className="facts">
            <span>{categoryLabel(job.category)}</span>
            {(job.location || job.province) && <span><MapPinIcon width={13} />{[job.location, job.province].filter(Boolean).join(", ")}</span>}
            <span><ClockIcon width={13} />Due {date(job.deadline)}</span>
          </span>
          <p style={{ whiteSpace: "pre-line", maxWidth: "65ch" }}>{job.description}</p>
          <div className="ledger">
            <div><span>You deliver</span><span>{job.deliverables}</span></div>
            <div><span>Usage rights</span><span>{job.usageRights}</span></div>
          </div>
          {job.bookingId && business && <Link className="btn btn-secondary btn-sm" style={{ alignSelf: "flex-start" }} to={`/app/bookings/${job.bookingId}`}>Open the booking</Link>}
        </section>
        {business ? <Applicants view={data} reload={reload} /> : <CreatorSide view={data} reload={reload} />}
        {business && job.status === "open" && <Suggestions jobId={job.id} />}
      </div>
    </>
  );
}

function Applicants({ view, reload }: { view: JobView; reload: () => void }) {
  const toast = useToast();
  const navigate = useNavigate();
  const [busy, setBusy] = useState("");
  const [hiring, setHiring] = useState<Applicant | null>(null);
  const [closing, setClosing] = useState(false);
  const open = view.job.status === "open";

  async function act(key: string, run: () => Promise<void>) {
    setBusy(key);
    try {
      await run();
    } catch (failure) {
      toast(errorMessage(failure), "error");
    } finally {
      setBusy("");
    }
  }

  return (
    <section className="card stack" aria-labelledby="applicants-heading">
      <div className="row-between">
        <h2 id="applicants-heading" style={{ margin: 0 }}>Applicants <span className="subtle" style={{ fontWeight: 500 }}>({view.applications.length})</span></h2>
        {open && <Button size="sm" variant="ghost" onClick={() => setClosing(true)}>Close job</Button>}
      </div>
      {view.applications.length === 0 ? (
        <EmptyState title="No applications yet">Verified creators in this category can see your job. Applications appear here as they come in.</EmptyState>
      ) : (
        <div>
          {view.applications.map((applicant) => (
            <article key={applicant.id} className="applicant">
              <div className="row-between" style={{ alignItems: "flex-start", gap: 12 }}>
                <div className="stack-sm" style={{ gap: 4 }}>
                  <span className="row" style={{ gap: 8 }}>
                    <span className="strong">{applicant.creator.name}</span>
                    <StatusChip status={applicationTone[applicant.status]!} label={applicationLabel[applicant.status]} />
                  </span>
                  <span className="row small" style={{ gap: 10 }}>
                    <VerifiedBadge verified={applicant.creator.idVerified} />
                    <Rating value={applicant.creator.rating} count={applicant.creator.reviewCount} />
                    <span className="muted">{applicant.creator.completedJobs} job{applicant.creator.completedJobs === 1 ? "" : "s"} done</span>
                  </span>
                </div>
                <span className="quote">{money(applicant.quoteCents)}</span>
              </div>
              <p style={{ whiteSpace: "pre-line", margin: 0, maxWidth: "65ch" }}>{applicant.note}</p>
              {applicant.portfolioUrls.length > 0 && (
                <div className="applicant-work">{applicant.portfolioUrls.map((url) => <img key={url} src={url} alt="" loading="lazy" />)}</div>
              )}
              <div className="row" style={{ gap: 8 }}>
                {applicant.creator.handle && <Link className="btn btn-ghost btn-sm" to={`/c/${applicant.creator.handle}`}>View Creator Hub</Link>}
                {open && applicant.status === "submitted" && (
                  <Button size="sm" loading={busy === `s-${applicant.id}`} onClick={() => act(`s-${applicant.id}`, async () => {
                    await api(`/applications/${applicant.id}/shortlist`, { method: "POST" });
                    toast(`${applicant.creator.name} shortlisted.`);
                    reload();
                  })}>Shortlist</Button>
                )}
                {open && ["submitted", "shortlisted"].includes(applicant.status) && (
                  <Button size="sm" variant="primary" onClick={() => setHiring(applicant)}>Hire for {money(applicant.quoteCents)}</Button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      <Modal open={hiring !== null} title={`Hire ${hiring?.creator.name ?? ""}?`} onClose={() => setHiring(null)}>
        {hiring && (
          <div className="stack">
            <p>This sends {hiring.creator.name} a booking for <span className="strong">{money(hiring.quoteCents)}</span> with the job's deadline, deliverables and usage rights.
              When they accept, the terms lock and the payment is secured until you approve the work.</p>
            <p className="small muted">The other applicants are told the job has been filled.</p>
            <Button variant="primary" loading={busy === "hire"} onClick={() => act("hire", async () => {
              const { bookingId } = await api<{ bookingId: string }>(`/applications/${hiring.id}/hire`, { method: "POST", json: {} });
              toast(`Booking sent to ${hiring.creator.name}.`);
              navigate(`/app/bookings/${bookingId}`);
            })}>Send booking</Button>
          </div>
        )}
      </Modal>
      <Modal open={closing} title="Close this job?" onClose={() => setClosing(false)}>
        <div className="stack">
          <p>Creators can no longer apply, and anyone who applied is told you didn't hire for this job.</p>
          <Button variant="primary" loading={busy === "close"} onClick={() => act("close", async () => {
            await api(`/jobs/${view.job.id}/close`, { method: "POST" });
            setClosing(false);
            toast("Job closed.");
            reload();
          })}>Close job</Button>
        </div>
      </Modal>
    </section>
  );
}

function CreatorSide({ view, reload }: { view: JobView; reload: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const mine = view.myApplication;
  if (mine && mine.status !== "withdrawn") {
    const messages: Record<string, string> = {
      submitted: `${view.job.businessName} will review your application.`,
      shortlisted: `You're on ${view.job.businessName}'s shortlist.`,
      hired: "You got the job! The booking is in your Bookings.",
      declined: "The business chose someone else this time.",
    };
    return (
      <section className="card stack" aria-labelledby="mine-heading">
        <div className="row-between">
          <h2 id="mine-heading" style={{ margin: 0 }}>Your application</h2>
          <StatusChip status={applicationTone[mine.status]!} label={applicationLabel[mine.status]} />
        </div>
        <p className="muted">{messages[mine.status]}</p>
        <div className="ledger"><div><span>Your quote</span><span>{money(mine.quoteCents)}</span></div></div>
        <p style={{ whiteSpace: "pre-line", margin: 0 }}>{mine.note}</p>
        {mine.status === "hired" && <Link className="btn btn-primary btn-sm" style={{ alignSelf: "flex-start" }} to="/app/bookings">Go to Bookings</Link>}
        {["submitted", "shortlisted"].includes(mine.status) && (
          <div><Button size="sm" variant="ghost" loading={busy} onClick={async () => {
            setBusy(true);
            try {
              await api(`/applications/${mine.id}/withdraw`, { method: "POST" });
              toast("Application withdrawn.");
              reload();
            } catch (failure) {
              toast(errorMessage(failure), "error");
            } finally {
              setBusy(false);
            }
          }}>Withdraw application</Button></div>
        )}
      </section>
    );
  }
  if (view.job.status !== "open") return <Notice tone="info">This job is no longer taking applications.</Notice>;
  return (
    <>
      {view.invited && <Notice tone="success">{view.job.businessName} invited you to apply for this job.</Notice>}
      <ApplyForm view={view} onApplied={reload} />
    </>
  );
}

function ApplyForm({ view, onApplied }: { view: JobView; onApplied: () => void }) {
  const toast = useToast();
  const { data: trust } = useApi<TrustStatus>("/trust/me");
  const { data: hub } = useApi<HubOwnView>("/hub");
  const work = (hub?.items ?? []).filter((item) => item.published);
  const [note, setNote] = useState("");
  const [quote, setQuote] = useState((view.job.budgetCents / 100).toFixed(0));
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    const quoteCents = parseRand(quote);
    if (!quoteCents || quoteCents <= 0) return setProblem("Enter your price in rand, for example 1400.");
    setBusy(true);
    setProblem("");
    try {
      await api(`/jobs/${view.job.id}/applications`, { method: "POST", json: { note, quoteCents, portfolio: picked } });
      toast(`Application sent to ${view.job.businessName}.`);
      onApplied();
    } catch (failure) {
      setProblem(errorMessage(failure));
      setBusy(false);
    }
  }

  if (trust && !trust.idVerified) {
    return (
      <Notice tone="warning">
        Businesses hire creators they can trust, so applying needs a verified ID. <Link to="/app/verify">Verify your ID</Link>; a Rebook admin checks it, usually within a day.
      </Notice>
    );
  }
  return (
    <form className="card stack" aria-labelledby="apply-heading" onSubmit={submit} noValidate>
      <h2 id="apply-heading" style={{ margin: 0 }}>Apply for this job</h2>
      {problem && <Notice tone="error">{problem}</Notice>}
      <Field label="Your price" hint={`Their budget is ${money(view.job.budgetCents)}. Rebook's 10% platform fee comes off your price.`}>
        <span className="input-prefix" style={{ maxWidth: 220 }}><span>R</span>
          <input className="input" inputMode="decimal" value={quote} onChange={(e) => setQuote(e.target.value)} required /></span>
      </Field>
      <Field label="Why you?" hint="Say how you'd do it and what similar work you've done. Two or three sentences is plenty.">
        <textarea className="textarea" value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} required />
      </Field>
      {work.length > 0 && (
        <fieldset className="stack-sm" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="strong small" style={{ marginBottom: 6 }}>Show your best work <span className="subtle">(optional, up to 6)</span></legend>
          <div className="pills">
            {work.map((item) => (
              <label key={item.id} className="pill-toggle">
                <input type="checkbox" checked={picked.includes(item.id)} disabled={!picked.includes(item.id) && picked.length >= 6}
                  onChange={(e) => setPicked(e.target.checked ? [...picked, item.id] : picked.filter((id) => id !== item.id))} />
                {item.title}
              </label>
            ))}
          </div>
        </fieldset>
      )}
      <div><Button type="submit" variant="primary" loading={busy} disabled={!note.trim()}>Send application</Button></div>
    </form>
  );
}
