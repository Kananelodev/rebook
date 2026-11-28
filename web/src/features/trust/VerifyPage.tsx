import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { api, errorMessage, uploadFile } from "../../lib/api.ts";
import { isCreator, isManager, useAuth } from "../../lib/auth.tsx";
import { dateTime } from "../../lib/format.ts";
import type { TrustStatus, Verification } from "../../lib/types.ts";
import { useApi } from "../../lib/useApi.ts";
import { CheckCircleIcon, CircleIcon, LockIcon } from "../../components/icons.tsx";
import { Button, ErrorState, Field, Notice, PageHead, PageLoader, StatusChip, useToast, VerifiedBadge } from "../../components/ui.tsx";

const looksLikeSaId = (value: string) => /^\d{13}$/.test(value.replace(/\s+/g, ""));

export function VerifyPage() {
  const { me } = useAuth();
  const { data, error, loading, reload } = useApi<TrustStatus>("/trust/me");
  if (loading && !data) return <PageLoader />;
  if (error && !data) return <ErrorState error={error} retry={reload} />;
  if (!data) return null;

  const contactDone = data.contact.email.verified && data.contact.phone.verified;
  const why = isCreator(me)
    ? "Clients book creators they can trust. Verified creators can publish services and apply for jobs."
    : isManager(me)
      ? "Creators accept work from businesses they can trust. Verify yourself, then your business."
      : "Creators accept bookings from people they can trust.";

  return (
    <>
      <PageHead title="GET " outline="VERIFIED" sub="trust is the whole marketplace" />
      <div className="stack-lg">
        <section className="card tinted stack-sm">
          <div className="steps-inline">
            <span className={contactDone ? "done" : ""}>{contactDone ? "✓" : "1"} Contact</span>
            <span className={data.idVerified ? "done" : ""}>{data.idVerified ? "✓" : "2"} Identity</span>
            {data.business && <span className={data.businessVerified ? "done" : ""}>{data.businessVerified ? "✓" : "3"} Business</span>}
          </div>
          <p className="small">{why}</p>
          <p className="row small muted" style={{ gap: 6 }}><LockIcon width={16} />Your documents are only seen by a Rebook reviewer, then deleted after the decision.</p>
        </section>

        <ContactCard status={data} reload={reload} />
        <IdentityCard status={data} enabled={contactDone} reload={reload} />
        {data.business && <BusinessCard status={data} reload={reload} />}

        {data.level === 2 && (!data.business || data.businessVerified) && (
          <Notice tone="success">
            You're fully verified. {isCreator(me) ? <Link to="/app/hub">Publish your services</Link> : <Link to="/creators">Find a creator</Link>}
          </Notice>
        )}
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------

function ContactCard({ status, reload }: { status: TrustStatus; reload: () => void }) {
  return (
    <section className="card stack" aria-labelledby="contact-heading">
      <h2 id="contact-heading" style={{ margin: 0 }}>1. Confirm your email and phone</h2>
      <CodeRow channel="email" label="Email" target={status.contact.email.target} verified={status.contact.email.verified} reload={reload} />
      <hr className="divider" style={{ margin: 0 }} />
      <CodeRow channel="phone" label="Mobile number" target={status.contact.phone.target} verified={status.contact.phone.verified} reload={reload} />
    </section>
  );
}

function CodeRow({ channel, label, target, verified, reload }:
  { channel: "email" | "phone"; label: string; target: string | null; verified: boolean; reload: () => void }) {
  const toast = useToast();
  const [phone, setPhone] = useState("");
  const [sent, setSent] = useState<{ sentTo: string; demoCode?: string } | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  if (verified) {
    return <p className="row" style={{ gap: 8 }}><CheckCircleIcon width={20} style={{ color: "var(--ok)" }} /><span><strong>{label}</strong> confirmed{target ? `: ${target}` : ""}</span></p>;
  }
  if (channel === "email" && !target) {
    return <p className="small muted">This account has no email address. Demo profiles come pre-verified.</p>;
  }

  async function send(event?: FormEvent) {
    event?.preventDefault();
    setBusy(true);
    setProblem("");
    try {
      setSent(await api(`/trust/contact/${channel}/send`, { method: "POST", json: channel === "phone" ? { phone } : {} }));
    } catch (failure) {
      setProblem(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  async function confirm(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setProblem("");
    try {
      await api(`/trust/contact/${channel}/confirm`, { method: "POST", json: { code } });
      toast(`${label} confirmed.`);
      reload();
    } catch (failure) {
      setProblem(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack-sm">
      <span className="strong">{label}</span>
      {problem && <Notice tone="error">{problem}</Notice>}
      {!sent ? (
        <form className="row" onSubmit={send} style={{ alignItems: "flex-end" }}>
          {channel === "email"
            ? <span className="grow muted">We'll send a 6-digit code to {target}.</span>
            : <label className="grow field"><span className="sr-only">Mobile number</span>
                <input className="input" type="tel" inputMode="tel" autoComplete="tel" placeholder="082 123 4567" value={phone} onChange={(e) => setPhone(e.target.value)} />
              </label>}
          <Button type="submit" loading={busy}>Send code</Button>
        </form>
      ) : (
        <form className="stack-sm" onSubmit={confirm}>
          <p className="small muted">We sent a code to {sent.sentTo}. <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setSent(null); setCode(""); }}>Change or resend</button></p>
          {sent.demoCode && <Notice tone="info">Demo mode: there's no inbox or SMS here, so your code is <strong className="mono">{sent.demoCode}</strong>.</Notice>}
          <div className="row" style={{ alignItems: "flex-end" }}>
            <label className="field"><span className="sr-only">Code</span>
              <input className="input code-input" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
            </label>
            <Button type="submit" variant="primary" loading={busy} disabled={code.length !== 6}>Confirm</Button>
          </div>
        </form>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------

function IdentityCard({ status, enabled, reload }: { status: TrustStatus; enabled: boolean; reload: () => void }) {
  const toast = useToast();
  const current = status.identity;
  const [form, setForm] = useState({ legalName: "", idNumber: "" });
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  async function start(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setProblem("");
    try {
      await api("/trust/person", { method: "POST", json: { ...form, consent } });
      reload();
    } catch (failure) {
      setProblem(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card stack" aria-labelledby="id-heading">
      <div className="row-between">
        <h2 id="id-heading" style={{ margin: 0 }}>2. Verify your identity</h2>
        <VerifiedBadge verified={status.idVerified} />
      </div>
      {!enabled && !status.idVerified ? (
        <p className="muted">Confirm your email and phone first.</p>
      ) : current?.status === "approved" ? (
        <p className="muted">Approved {current.decidedAt ? dateTime(current.decidedAt) : ""}. Your documents have been deleted; only the result is kept.</p>
      ) : current?.status === "pending" ? (
        <Notice tone="info">Thanks, your documents are with a Rebook reviewer. You'll see the result here, usually within a day.</Notice>
      ) : current?.status === "collecting" ? (
        <DocumentUploads verification={current} kinds={[
          { kind: "id_document", label: "Photo of your ID (smart card front or green ID book photo page)" },
          { kind: "selfie", label: "A selfie, holding your ID next to your face", capture: true },
        ]} onDone={() => { toast("Submitted for review."); reload(); }} reload={reload} />
      ) : (
        <form className="stack" onSubmit={start} noValidate>
          {current?.status === "rejected" && <Notice tone="error">Your last attempt wasn't approved: {current.reason} You can try again below.</Notice>}
          {problem && <Notice tone="error">{problem}</Notice>}
          <Field label="Full legal name" hint="As it appears on your ID.">
            <input className="input" autoComplete="name" value={form.legalName} maxLength={120} onChange={(e) => setForm({ ...form, legalName: e.target.value })} />
          </Field>
          <Field label="South African ID number" hint={form.idNumber && !looksLikeSaId(form.idNumber) ? "An SA ID number has 13 digits." : "We check the number and keep only its last 4 digits."}>
            <input className="input" inputMode="numeric" value={form.idNumber} maxLength={16} onChange={(e) => setForm({ ...form, idNumber: e.target.value })} />
          </Field>
          <label className="check"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /><span className="small">{status.consentText}</span></label>
          <div><Button type="submit" variant="primary" loading={busy} disabled={!consent || !looksLikeSaId(form.idNumber) || !form.legalName.trim()}>Continue</Button></div>
        </form>
      )}
    </section>
  );
}

function BusinessCard({ status, reload }: { status: TrustStatus; reload: () => void }) {
  const toast = useToast();
  const business = status.business!;
  const current = business.verification;
  const [form, setForm] = useState({ registeredName: business.businessName, registrationNumber: "" });
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  async function start(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setProblem("");
    try {
      await api("/trust/business", { method: "POST", json: { ...form, consent } });
      reload();
    } catch (failure) {
      setProblem(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card stack" aria-labelledby="biz-heading">
      <div className="row-between">
        <h2 id="biz-heading" style={{ margin: 0 }}>3. Verify {business.businessName}</h2>
        <VerifiedBadge kind="business" verified={status.businessVerified} />
      </div>
      {!status.idVerified ? (
        <p className="muted">Verify your own identity first.</p>
      ) : current?.status === "approved" ? (
        <p className="muted">Business verified {current.decidedAt ? dateTime(current.decidedAt) : ""}.</p>
      ) : current?.status === "pending" ? (
        <Notice tone="info">Your business documents are with a Rebook reviewer.</Notice>
      ) : current?.status === "collecting" ? (
        <DocumentUploads verification={current} kinds={[
          { kind: "business_proof", label: "CIPC registration certificate, or proof of business address (photo or PDF)", pdf: true },
        ]} onDone={() => { toast("Submitted for review."); reload(); }} reload={reload} />
      ) : (
        <form className="stack" onSubmit={start} noValidate>
          {current?.status === "rejected" && <Notice tone="error">Not approved: {current.reason} You can try again.</Notice>}
          {problem && <Notice tone="error">{problem}</Notice>}
          <Field label="Registered business name"><input className="input" value={form.registeredName} maxLength={160} onChange={(e) => setForm({ ...form, registeredName: e.target.value })} /></Field>
          <Field label="CIPC registration number" hint="Format YYYY/NNNNNN/NN, for example 2021/123456/07.">
            <input className="input" value={form.registrationNumber} maxLength={14} placeholder="2021/123456/07" onChange={(e) => setForm({ ...form, registrationNumber: e.target.value })} />
          </Field>
          <label className="check"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /><span className="small">{status.consentText}</span></label>
          <div><Button type="submit" variant="primary" loading={busy} disabled={!consent}>Continue</Button></div>
        </form>
      )}
    </section>
  );
}

function DocumentUploads({ verification, kinds, onDone, reload }: {
  verification: Verification;
  kinds: { kind: string; label: string; capture?: boolean; pdf?: boolean }[];
  onDone: () => void;
  reload: () => void;
}) {
  const [busy, setBusy] = useState("");
  const [problem, setProblem] = useState("");
  const have = new Set(verification.documents);

  async function upload(kind: string, file: File | undefined) {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) return setProblem("Upload a file up to 5 MB.");
    setBusy(kind);
    setProblem("");
    try {
      await uploadFile(`/trust/verifications/${verification.id}/documents/${kind}`, file);
      reload();
    } catch (failure) {
      setProblem(errorMessage(failure));
    } finally {
      setBusy("");
    }
  }

  async function submit() {
    setBusy("submit");
    setProblem("");
    try {
      await api(`/trust/verifications/${verification.id}/submit`, { method: "POST" });
      onDone();
    } catch (failure) {
      setProblem(errorMessage(failure));
      setBusy("");
    }
  }

  return (
    <div className="stack">
      {problem && <Notice tone="error">{problem}</Notice>}
      {kinds.map((item) => (
        <Field key={item.kind} label={item.label} hint={have.has(item.kind) ? "Uploaded. Choose another file to replace it." : "A clear, uncropped photo in good light."}>
          <span className="row" style={{ gap: 8 }}>
            {have.has(item.kind) ? <CheckCircleIcon width={20} style={{ color: "var(--ok)" }} /> : <CircleIcon width={20} />}
            <input className="input grow" type="file" disabled={busy !== ""}
              accept={item.pdf ? "image/png,image/jpeg,image/webp,application/pdf" : "image/png,image/jpeg,image/webp"}
              {...(item.capture ? { capture: "user" as const } : {})}
              onChange={(e) => upload(item.kind, e.target.files?.[0])} />
          </span>
        </Field>
      ))}
      <div className="row">
        <Button variant="primary" loading={busy === "submit"} disabled={!kinds.every((item) => have.has(item.kind))} onClick={submit}>Submit for review</Button>
        <StatusChip status="draft" label="Not submitted yet" />
      </div>
    </div>
  );
}
