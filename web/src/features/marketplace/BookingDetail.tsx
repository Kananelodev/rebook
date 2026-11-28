import { useRef, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router";
import { api, downloadFile, errorMessage, uploadFile } from "../../lib/api.ts";
import { bytes, dateTime, money, statusLabel } from "../../lib/format.ts";
import type { BookingView } from "../../lib/types.ts";
import { useApi } from "../../lib/useApi.ts";
import { DownloadIcon, FingerprintIcon, LockIcon, UploadIcon } from "../../components/icons.tsx";
import {
  BookingStepper, Button, ErrorState, Field, Modal, MoneySummary, Notice, PageHead, PageLoader, Rating, Simulated, StarInput, StatusChip,
  useToast, VerifiedBadge,
} from "../../components/ui.tsx";

const imageName = /\.(png|jpe?g|webp|gif)$/i;

export function BookingDetail() {
  const { id = "" } = useParams();
  const { data: booking, error, loading, reload, setData } = useApi<BookingView>(`/bookings/${id}`);
  if (loading && !booking) return <PageLoader />;
  if (error && !booking) return <ErrorState error={error} retry={reload} />;
  if (!booking) return null;
  const creator = booking.viewerRole === "creator";
  const other = creator ? booking.requester.name : booking.creator.name;

  return (
    <>
      <PageHead back={{ to: "/app/bookings", label: "Bookings" }} title={booking.terms.scope}
        sub={<span className="row" style={{ gap: 8 }}><StatusChip status={booking.status} /><span>{creator ? "For" : "With"} {other}</span>
          {booking.trust && (creator
            ? (booking.trust.requester.verified
              ? <VerifiedBadge kind={booking.trust.requester.kind === "business" ? "business" : "id"} verified />
              : <span className="chip chip-warning">{booking.trust.requester.kind === "business" ? "Business not verified yet" : "ID not verified yet"}</span>)
            : <VerifiedBadge verified={booking.trust.creatorIdVerified} />)}</span>} />
      <div className="stack-lg">
        <div className="card stack">
          <BookingStepper status={booking.status} />
          <NextStep booking={booking} />
        </div>

        <Actions booking={booking} onChange={setData} />
        {booking.status === "approved" && <ReviewSection booking={booking} onChange={setData} />}

        <section className="card stack" aria-labelledby="terms-heading">
          <div className="row-between">
            <h2 id="terms-heading" style={{ margin: 0 }}>Agreed terms</h2>
            {booking.locked && <span className="row small muted" style={{ gap: 4 }}><LockIcon width={16} />Locked</span>}
          </div>
          <MoneySummary terms={booking.terms} />
          {booking.payment && (
            <Notice tone="success">
              <span className="row" style={{ gap: 8 }}><strong>Payment secured</strong><Simulated /></span>
              The fee was secured on {dateTime(booking.payment.at)} and is released when the work is approved.
            </Notice>
          )}
          {booking.requirements && (
            <div className="stack-sm"><span className="caption">REQUIREMENTS</span><p style={{ whiteSpace: "pre-line" }}>{booking.requirements}</p></div>
          )}
          {booking.brief && (
            <div className="stack-sm"><span className="caption">BRIEF</span>
              <p><span className="strong">{booking.brief.title}</span>{booking.brief.objective && <> · {booking.brief.objective}</>}</p></div>
          )}
          {creator && booking.creator.handle === null && <p className="subtle">Booked by {booking.requester.name}.</p>}
          {!creator && booking.creator.handle && (
            <Link className="small tap" to={`/c/${booking.creator.handle}`}>View {booking.creator.name}'s Creator Hub</Link>
          )}
        </section>

        {booking.deliverables.length > 0 && <Deliverables booking={booking} />}
        {booking.settlement && <Settlement booking={booking} />}

        <section className="card" aria-labelledby="history-heading">
          <h2 id="history-heading">History</h2>
          <ol className="timeline">
            {booking.history.map((entry, index) => (
              <li key={index}>
                <span>
                  <span className="strong">{statusLabel[entry.to]}</span> by {entry.byName}
                  <span className="subtle"> · {dateTime(entry.at)}</span>
                  {entry.note && <><br /><span className="muted">"{entry.note}"</span></>}
                </span>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </>
  );
}

function NextStep({ booking }: { booking: BookingView }) {
  const creator = booking.viewerRole === "creator";
  const lastNote = [...booking.history].reverse().find((entry) => entry.to === "changes_requested")?.note;
  const messages: Record<string, [string, string]> = {
    requested: ["Review the terms and accept to start. The payment is secured when you accept.", `Waiting for ${booking.creator.name} to accept.`],
    accepted: ["Payment is secured. Deliver your work when it's ready.", `${booking.creator.name} is working on it. Payment is secured.`],
    delivered: [`Delivered. Waiting for ${booking.requester.name} to review.`, "The work is ready. Review it, then approve or ask for changes."],
    changes_requested: [`Changes requested${lastNote ? `: "${lastNote}"` : ""}. Deliver a revised version.`, `Waiting for ${booking.creator.name} to send a revised version.`],
    approved: ["Approved. The payout is in your earnings record.", "Approved and complete. Thank you!"],
  };
  const [forCreator, forRequester] = messages[booking.status];
  return <p className="muted">{creator ? forCreator : forRequester}</p>;
}

function Actions({ booking, onChange }: { booking: BookingView; onChange: (b: BookingView) => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState("");
  const [changesOpen, setChangesOpen] = useState(false);
  const { actions } = booking;
  if (!actions.accept && !actions.deliver && !actions.approve && !actions.requestChanges) return null;

  async function run(action: string, done: string, json?: unknown) {
    setBusy(action);
    try {
      onChange(await api<BookingView>(`/bookings/${booking.id}/${action}`, { method: "POST", ...(json ? { json } : {}) }));
      toast(done);
      return true;
    } catch (failure) {
      toast(errorMessage(failure), "error");
      return false;
    } finally {
      setBusy("");
    }
  }

  return (
    <section className="card stack" aria-label="Next action">
      {actions.accept && (
        <>
          <h2 style={{ margin: 0 }}>Accept this booking?</h2>
          <p className="muted">Accepting locks the terms below and secures the payment before you start work.</p>
          <div><Button variant="primary" loading={busy === "accept"} onClick={() => run("accept", "Booking accepted. Payment secured.")}>Accept booking</Button></div>
        </>
      )}
      {actions.deliver && <DeliverForm booking={booking} onChange={onChange} />}
      {(actions.approve || actions.requestChanges) && (
        <>
          <h2 style={{ margin: 0 }}>Review the delivery</h2>
          <p className="muted">Open the files below. Approving releases the payment to {booking.creator.name}.</p>
          <div className="row">
            <Button variant="primary" loading={busy === "approve"} onClick={() => run("approve", "Approved. Thanks for booking on Rebook!")}>Approve work</Button>
            <Button onClick={() => setChangesOpen(true)}>Request changes</Button>
          </div>
          <ChangesModal open={changesOpen} onClose={() => setChangesOpen(false)} busy={busy === "request-changes"}
            onSubmit={async (note) => {
              if (await run("request-changes", "Change request sent.", { note })) setChangesOpen(false);
            }} />
        </>
      )}
    </section>
  );
}

/** After approval: the client rates the work once; the creator can reply once. */
function ReviewSection({ booking, onChange }: { booking: BookingView; onChange: (b: BookingView) => void }) {
  const toast = useToast();
  const [rating, setRating] = useState(0);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const { review, actions } = booking;
  const creator = booking.viewerRole === "creator";
  if (!review && !actions.review) {
    return creator ? <p className="muted small">{booking.requester.name} hasn't left a review yet.</p> : null;
  }

  async function send(path: string, json: unknown, done: string) {
    setBusy(true);
    setProblem("");
    try {
      onChange(await api<BookingView>(`/bookings/${booking.id}/${path}`, { method: "POST", json }));
      toast(done);
      setText("");
    } catch (failure) {
      setProblem(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  if (!review) {
    return (
      <form className="card stack" aria-labelledby="review-heading"
        onSubmit={(event) => { event.preventDefault(); void send("review", { rating, comment: text.trim() }, "Thanks! Your review is on their Creator Hub."); }}>
        <h2 id="review-heading" style={{ margin: 0 }}>How did {booking.creator.name} do?</h2>
        <p className="muted small">Your review shows on their public page and helps other businesses hire with confidence. You can only review once.</p>
        {problem && <Notice tone="error">{problem}</Notice>}
        <StarInput value={rating} onChange={setRating} />
        <Field label="What should others know?" optional>
          <textarea className="textarea" value={text} maxLength={600} onChange={(e) => setText(e.target.value)}
            placeholder="On time, easy to work with, and our customers loved the photos." />
        </Field>
        <div><Button type="submit" variant="primary" loading={busy} disabled={!rating}>Post review</Button></div>
      </form>
    );
  }

  return (
    <section className="card stack" aria-labelledby="review-heading">
      <h2 id="review-heading" style={{ margin: 0 }}>{creator ? `${booking.requester.name}'s review` : "Your review"}</h2>
      <Rating value={review.rating} count={1} size={18} />
      {review.comment && <blockquote className="review-quote">“{review.comment}”</blockquote>}
      {review.reply && <p className="review-reply"><span className="strong">{booking.creator.name} replied:</span> {review.reply}</p>}
      {actions.replyToReview && (
        <form className="stack-sm" onSubmit={(event) => { event.preventDefault(); void send("review/reply", { reply: text.trim() }, "Reply posted."); }}>
          {problem && <Notice tone="error">{problem}</Notice>}
          <Field label="Reply publicly" optional hint="One reply, shown under the review on your Creator Hub.">
            <textarea className="textarea" value={text} maxLength={400} onChange={(e) => setText(e.target.value)} placeholder="Thank you! It was a pleasure." />
          </Field>
          <div><Button type="submit" loading={busy} disabled={!text.trim()}>Post reply</Button></div>
        </form>
      )}
    </section>
  );
}

function DeliverForm({ booking, onChange }: { booking: BookingView; onChange: (b: BookingView) => void }) {
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!file) return setProblem("Choose the file to deliver.");
    if (file.size > 5 * 1024 * 1024) return setProblem("Files must be 5 MB or smaller. Zip several files together if needed.");
    setBusy(true);
    setProblem("");
    try {
      const params = new URLSearchParams({ filename: file.name, ...(note.trim() ? { note: note.trim() } : {}) });
      onChange(await uploadFile<BookingView>(`/bookings/${booking.id}/deliver?${params}`, file));
      toast("Delivered. A fingerprinted copy is in your Vault.");
      if (input.current) input.current.value = "";
      setFile(null);
      setNote("");
    } catch (failure) {
      setProblem(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="stack" onSubmit={submit}>
      <h2 style={{ margin: 0 }}>{booking.status === "changes_requested" ? "Deliver a revised version" : "Deliver your work"}</h2>
      <p className="muted small">The file is saved to your Vault with its fingerprint, so you always keep a record of what you delivered.</p>
      {problem && <Notice tone="error">{problem}</Notice>}
      <Field label="File" hint="Up to 5 MB. Zip several files together if needed.">
        <input ref={input} className="input" type="file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
      </Field>
      <Field label="Note to the client" optional>
        <input className="input" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder="Here are the edited photos. Let me know what you think!" />
      </Field>
      <div><Button type="submit" variant="primary" loading={busy}><UploadIcon />Deliver</Button></div>
    </form>
  );
}

function ChangesModal({ open, onClose, onSubmit, busy }: { open: boolean; onClose: () => void; onSubmit: (note: string) => void; busy: boolean }) {
  const [note, setNote] = useState("");
  return (
    <Modal open={open} title="Request changes" onClose={onClose}>
      <form className="stack" onSubmit={(event) => { event.preventDefault(); if (note.trim()) onSubmit(note.trim()); }}>
        <Field label="What needs to change?" hint="Be specific. Changes should stay within the agreed scope.">
          <textarea className="textarea" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} required />
        </Field>
        <Button type="submit" variant="primary" loading={busy} disabled={!note.trim()}>Send request</Button>
      </form>
    </Modal>
  );
}

function Deliverables({ booking }: { booking: BookingView }) {
  const toast = useToast();
  const latest = booking.deliverables.at(-1)?.id;
  return (
    <section className="card" aria-labelledby="files-heading">
      <h2 id="files-heading">Delivered files</h2>
      <ul className="list">
        {[...booking.deliverables].reverse().map((file) => (
          <li key={file.id} className="stack-sm">
            <div className="row" style={{ alignItems: "flex-start" }}>
              {imageName.test(file.filename) && (
                <img className="thumb" src={`/api/bookings/${booking.id}/deliverables/${file.id}/preview`} alt="" />
              )}
              <div className="grow stack-sm" style={{ gap: 2 }}>
                <span className="strong break">{file.filename} {file.id === latest && <StatusChip status="accepted" label="Latest" />}</span>
                <span className="subtle">{bytes(file.sizeBytes)} · {dateTime(file.submittedAt)}</span>
                {file.note && <span className="small">"{file.note}"</span>}
                <span className="hash"><FingerprintIcon width={14} height={14} style={{ verticalAlign: "-2px" }} /> {file.sha256}</span>
              </div>
              <Button size="sm" variant="ghost" onClick={() =>
                downloadFile(`/bookings/${booking.id}/deliverables/${file.id}`, file.filename).catch((e) => toast(errorMessage(e), "error"))}>
                <DownloadIcon />Download
              </Button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Settlement({ booking }: { booking: BookingView }) {
  const s = booking.settlement!;
  const creator = booking.viewerRole === "creator";
  return (
    <section className="card stack" aria-labelledby="settlement-heading">
      <div className="row-between">
        <h2 id="settlement-heading" style={{ margin: 0 }}>{creator ? "Your payout" : "What you paid"}</h2>
        <Simulated />
      </div>
      {creator ? (
        <div className="ledger">
          <div><span>Agreed fee</span><span>{money(s.agreedFeeCents, s.currency)}</span></div>
          <div><span className="muted">Platform fee (10%)</span><span>−{money(s.platformFeeCents ?? 0, s.currency)}</span></div>
          {Boolean(s.mentorShareCents) && <div><span className="muted">Mentor share</span><span>−{money(s.mentorShareCents ?? 0, s.currency)}</span></div>}
          {Boolean(s.campaignBonusNetCents) && <div><span className="muted">Campaign bonus</span><span>+{money(s.campaignBonusNetCents ?? 0, s.currency)}</span></div>}
          <div className="total"><span>Payout</span><span>{money(s.payoutCents ?? 0, s.currency)}</span></div>
        </div>
      ) : (
        <div className="ledger">
          <div><span>Creator's fee</span><span>{money(s.agreedFeeCents, s.currency)}</span></div>
          <div><span className="muted">Booking fee (10%)</span><span>{money(s.bookingFeeCents ?? 0, s.currency)}</span></div>
          {Boolean(s.bonusSpendCents) && <div><span className="muted">Campaign bonuses</span><span>{money(s.bonusSpendCents ?? 0, s.currency)}</span></div>}
          <div className="total"><span>Total charged</span><span>{money(s.chargeCents ?? 0, s.currency)}</span></div>
        </div>
      )}
      <p className="subtle">Simulated settlement. No real money has moved.</p>
    </section>
  );
}
