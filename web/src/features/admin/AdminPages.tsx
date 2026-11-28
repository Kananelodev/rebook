import { useState } from "react";
import { Link } from "react-router";
import { api, errorMessage } from "../../lib/api.ts";
import { isAdmin } from "../../lib/auth.tsx";
import { dateTime } from "../../lib/format.ts";
import type { QueueItem, ReportItem } from "../../lib/types.ts";
import { useApi } from "../../lib/useApi.ts";
import { RoleGate } from "../../components/layout.tsx";
import { CheckCircleIcon, LockIcon } from "../../components/icons.tsx";
import { Button, EmptyState, ErrorState, Field, Notice, PageHead, PageLoader, StatusChip, useToast } from "../../components/ui.tsx";

const docLabels: Record<string, string> = {
  id_document: "ID document", selfie: "Selfie with ID", business_proof: "Business proof",
};
const reasonLabels: Record<string, string> = {
  fake_or_impersonation: "Fake profile or impersonation", stolen_work: "Stolen work", scam_or_fraud: "Scam or fraud",
  inappropriate: "Inappropriate content", other: "Other",
};

export function VerificationsPage() {
  return (
    <RoleGate allow={isAdmin} message="Only Rebook admins can review verifications.">
      <Verifications />
    </RoleGate>
  );
}

function Verifications() {
  const [tab, setTab] = useState<"pending" | "approved" | "rejected">("pending");
  const { data, error, loading, reload } = useApi<QueueItem[]>(`/admin/verifications?status=${tab}`);
  return (
    <>
      <PageHead title="REV" outline="IEW" sub="verification queue" />
      <Notice tone="info">
        <span className="row" style={{ gap: 6 }}><LockIcon width={16} /><strong>Handle with care.</strong></span>
        Documents are visible only to admins and are deleted the moment you decide. Check that the name and ID number match the document, and that the selfie matches the ID photo.
      </Notice>
      <div className="tabs" role="tablist" style={{ marginTop: 20 }}>
        {(["pending", "approved", "rejected"] as const).map((key) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}>{key[0]!.toUpperCase() + key.slice(1)}</button>
        ))}
      </div>
      {error && <ErrorState error={error} retry={reload} />}
      {loading && !data ? <PageLoader /> : data && data.length === 0 ? (
        <div className="card"><EmptyState icon={<CheckCircleIcon />} title={tab === "pending" ? "Nothing waiting for review" : `No ${tab} verifications`} /></div>
      ) : (
        <div className="stack">{data?.map((item) => <QueueCard key={item.id} item={item} onDecided={reload} />)}</div>
      )}
    </>
  );
}

function QueueCard({ item, onDecided }: { item: QueueItem; onDecided: () => void }) {
  const toast = useToast();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  async function decide(decision: "approved" | "rejected") {
    setBusy(true);
    try {
      await api(`/admin/verifications/${item.id}/decision`, { method: "POST", json: { decision, reason } });
      toast(decision === "approved" ? `${item.accountName} approved. Documents deleted.` : "Rejected with your reason. Documents deleted.");
      onDecided();
    } catch (failure) {
      toast(errorMessage(failure), "error");
      setBusy(false);
    }
  }

  return (
    <article className="card stack">
      <div className="row-between">
        <div>
          <h2 style={{ margin: 0 }}>{item.kind === "business" ? item.businessName ?? item.details.registeredName : item.accountName}</h2>
          <p className="meta muted" style={{ marginTop: 4 }}>{item.kind === "business" ? "Business" : "Identity"} · submitted {item.submittedAt ? dateTime(item.submittedAt) : "-"}</p>
        </div>
        <StatusChip status={item.status === "approved" ? "approved" : item.status === "rejected" ? "changes_requested" : "requested"}
          label={item.status[0]!.toUpperCase() + item.status.slice(1)} />
      </div>
      <dl className="ledger small">
        {Object.entries(item.details).filter(([key]) => !["idNumberHash", "sample"].includes(key)).map(([key, value]) => (
          <div key={key}><dt className="muted">{key.replace(/([A-Z])/g, " $1").toLowerCase()}</dt><dd>{String(value)}</dd></div>
        ))}
        {item.kind === "person" && <div><dt className="muted">account name</dt><dd>{item.accountName}</dd></div>}
      </dl>
      {item.status === "pending" ? (
        <>
          <div className="grid-2">
            {item.documents.map((kind) => (
              <figure key={kind} style={{ margin: 0 }} className="stack-sm">
                <figcaption className="caption">{docLabels[kind] ?? kind}</figcaption>
                <DocumentView id={item.id} kind={kind} />
              </figure>
            ))}
          </div>
          {rejecting ? (
            <div className="stack-sm">
              <Field label="Reason (the person will see this)">
                <textarea className="textarea" value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)}
                  placeholder="The ID photo is blurry. Please retake it in good light." />
              </Field>
              <div className="row">
                <Button variant="danger" loading={busy} disabled={!reason.trim()} onClick={() => decide("rejected")}>Reject</Button>
                <Button variant="ghost" onClick={() => setRejecting(false)}>Cancel</Button>
              </div>
            </div>
          ) : (
            <div className="cta-bar" style={{ marginTop: 0 }}>
              <Button onClick={() => setRejecting(true)}>Reject…</Button>
              <Button variant="primary" loading={busy} onClick={() => decide("approved")}>Approve</Button>
            </div>
          )}
        </>
      ) : (
        <p className="small muted">{item.status === "rejected" ? `Reason: ${item.reason}` : "Approved"}{item.decidedAt ? ` · ${dateTime(item.decidedAt)}` : ""} · documents deleted</p>
      )}
    </article>
  );
}

/** PDFs open in a new tab; images show inline. Both are served admin-only. */
function DocumentView({ id, kind }: { id: string; kind: string }) {
  const url = `/api/admin/verifications/${id}/documents/${kind}`;
  const [failed, setFailed] = useState(false);
  if (failed) return <a className="btn btn-secondary btn-sm" href={url} target="_blank" rel="noopener noreferrer">Open document (PDF)</a>;
  return <img className="doc-preview" src={url} alt={docLabels[kind] ?? kind} onError={() => setFailed(true)} />;
}

// ---------------------------------------------------------------------------

export function ReportsPage() {
  return (
    <RoleGate allow={isAdmin} message="Only Rebook admins can review reports.">
      <Reports />
    </RoleGate>
  );
}

function Reports() {
  const toast = useToast();
  const { data, error, loading, reload } = useApi<ReportItem[]>("/admin/reports");
  const [busy, setBusy] = useState("");
  const [notes, setNotes] = useState<Record<string, string>>({});

  async function resolve(id: string, outcome: "dismissed" | "hidden") {
    setBusy(id + outcome);
    try {
      await api(`/admin/reports/${id}/resolve`, { method: "POST", json: { outcome, note: notes[id] } });
      toast(outcome === "hidden" ? "Removed from public view." : "Report dismissed.");
      reload();
    } catch (failure) {
      toast(errorMessage(failure), "error");
    } finally {
      setBusy("");
    }
  }

  if (loading && !data) return <PageLoader />;
  return (
    <>
      <PageHead title="REP" outline="ORTS" sub="what the community flagged" />
      {error && <ErrorState error={error} retry={reload} />}
      {data && data.length === 0 ? (
        <div className="card"><EmptyState icon={<CheckCircleIcon />} title="No open reports" /></div>
      ) : (
        <div className="stack">
          {data?.map((report) => (
            <article key={report.id} className="card stack-sm">
              <div className="row-between">
                <h2 style={{ margin: 0 }}><Link to={`/c/${report.handle}`}>/c/{report.handle}</Link></h2>
                <StatusChip status="changes_requested" label={reasonLabels[report.reason] ?? report.reason} />
              </div>
              {report.itemId && <>
                <p><strong>{report.itemTitle}</strong> · <a href={`/api/public/media/${encodeURIComponent(report.itemId)}`} target="_blank" rel="noreferrer">View reported image</a></p>
                {report.evidenceUrl && <a href={report.evidenceUrl} target="_blank" rel="noreferrer">View original work evidence</a>}
              </>}
              {report.details && <p>"{report.details}"</p>}
              <p className="meta muted">Reported by {report.reporter} · {dateTime(report.createdAt)}</p>
              {report.itemId && <Field label="Decision reason">
                <textarea className="textarea" maxLength={500} value={notes[report.id] ?? ""} onChange={(event) => {
                  const note = event.target.value;
                  setNotes((current) => ({ ...current, [report.id]: note }));
                }} />
              </Field>}
              <div className="row">
                <Button size="sm" variant="danger" disabled={Boolean(busy || (report.itemId && !notes[report.id]?.trim()))} loading={busy === report.id + "hidden"} onClick={() => resolve(report.id, "hidden")}>{report.itemId ? "Hide item" : "Hide profile"}</Button>
                <Button size="sm" disabled={Boolean(busy || (report.itemId && !notes[report.id]?.trim()))} loading={busy === report.id + "dismissed"} onClick={() => resolve(report.id, "dismissed")}>Dismiss</Button>
              </div>
            </article>
          ))}
        </div>
      )}
    </>
  );
}
