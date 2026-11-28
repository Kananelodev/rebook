import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import type { PublicHub } from "../../lib/types.ts";
import { api, errorMessage } from "../../lib/api.ts";
import { useAuth } from "../../lib/auth.tsx";
import { useApi } from "../../lib/useApi.ts";
import { ShareIcon } from "../../components/icons.tsx";
import { Button, CopyButton, EmptyState, ErrorState, Field, Modal, Notice, PageLoader, useToast } from "../../components/ui.tsx";
import { HubView } from "./HubView.tsx";

export function PublicHubPage() {
  const { handle = "" } = useParams();
  const { data, error, loading, reload } = useApi<PublicHub>(`/public/creators/${encodeURIComponent(handle)}`);

  useEffect(() => {
    if (data) document.title = `${data.displayName} · ${data.discipline} · Rebook`;
    return () => {
      document.title = "Rebook";
    };
  }, [data]);

  if (loading && !data) return <PageLoader />;
  if (error) {
    return (
      <div className="container" style={{ padding: "48px 16px" }}>
        {"status" in error && (error as { status: number }).status === 404 ? (
          <div className="card">
            <EmptyState title="This Creator Hub isn't available" action={<Link className="btn btn-secondary" to="/creators">Browse creators</Link>}>
              The link may be wrong, or the creator has made their page private.
            </EmptyState>
          </div>
        ) : <ErrorState error={error} retry={reload} />}
      </div>
    );
  }
  if (!data) return null;
  const url = `${window.location.origin}/c/${data.handle}`;
  return (
    <div className="container" style={{ padding: "24px 20px 0", maxWidth: 640 }}>
      <div className="row-between" style={{ marginBottom: 16 }}>
        <Link className="back" to="/creators" style={{ margin: 0 }}>← All creators</Link>
        <span className="row">
          {typeof navigator.share === "function" && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigator.share({ title: data.displayName, url }).catch(() => {})}>
              <ShareIcon />Share
            </button>
          )}
          <CopyButton size="sm" text={url} label="Copy link" />
        </span>
      </div>
      <HubView hub={data} itemAction={(itemId) => <ReportLink handle={data.handle} itemId={itemId} />} />
      <ReportLink handle={data.handle} />
    </div>
  );
}

const reasons: [string, string][] = [
  ["fake_or_impersonation", "Fake profile or impersonation"], ["stolen_work", "This is someone else's work"],
  ["scam_or_fraud", "Scam or fraud"], ["inappropriate", "Inappropriate content"], ["other", "Something else"],
];

/** Signed-in visitors can flag a profile for a Rebook admin to review. */
function ReportLink({ handle, itemId }: { handle: string; itemId?: string }) {
  const { me } = useAuth();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState(itemId ? "stolen_work" : "");
  const [evidenceUrl, setEvidenceUrl] = useState("");
  const title = itemId ? "Report copied work" : "Report this profile";
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  if (me?.creatorHandle === handle) return null;
  if (!me) {
    const next = encodeURIComponent(`/c/${handle}`);
    return (
      <div style={{ textAlign: "center", marginTop: itemId ? 4 : 24 }}>
        <Link className="btn btn-ghost btn-sm" to={`/signin?next=${next}`}>{title}</Link>
      </div>
    );
  }
  async function send() {
    setBusy(true);
    setProblem("");
    try {
      await api("/reports", { method: "POST", json: { handle, reason, details, itemId, evidenceUrl } });
      toast("Thanks. A Rebook admin will review your report.");
      setOpen(false);
    } catch (failure) {
      setProblem(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div style={{ textAlign: "center", marginTop: itemId ? 4 : 24 }}><button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(true)}>{title}</button></div>
      <Modal open={open} title={title} onClose={() => setOpen(false)}>
        <div className="stack">
          {problem && <Notice tone="error">{problem}</Notice>}
          {!itemId && <fieldset className="stack-sm" style={{ border: 0, padding: 0, margin: 0 }}>
            <legend className="strong small" style={{ marginBottom: 6 }}>What's wrong?</legend>
            {reasons.map(([value, label]) => (
              <label key={value} className="check"><input type="radio" name="reason" value={value} checked={reason === value} onChange={() => setReason(value)} /><span>{label}</span></label>
            ))}
          </fieldset>}
          {itemId && <Field label="Link to the original work"><input className="input" type="url" value={evidenceUrl} maxLength={800} onChange={(e) => setEvidenceUrl(e.target.value)} /></Field>}
          <Field label={itemId ? "Explain what was copied" : "Details"} optional={!itemId}><textarea className="textarea" value={details} maxLength={1000} onChange={(e) => setDetails(e.target.value)} /></Field>
          <Button variant="primary" loading={busy} disabled={!reason || Boolean(itemId && (!details.trim() || !evidenceUrl.trim()))} onClick={send}>Send report</Button>
        </div>
      </Modal>
    </>
  );
}
