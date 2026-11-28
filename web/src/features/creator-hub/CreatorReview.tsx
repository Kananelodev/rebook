import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { api, downloadFile, errorMessage } from "../../lib/api.ts";
import type { Asset } from "../../lib/types.ts";
import { useApi } from "../../lib/useApi.ts";
import { Button, ErrorState, Field, Notice, PageHead, PageLoader } from "../../components/ui.tsx";

type Decision = "approved" | "changes_requested" | "rejected";
type Answers = {
  craft: string; goal: string; offer: string; sampleUrl: string; assetId: string;
  transcript: string; appeal: string; filename?: string; aiConsent?: boolean;
};
type Review = {
  id: string; status: Decision | "pending"; answers: Answers;
  analysis?: { timestamp: string; original: string; english: string; uncertainty: string; flag: string }[] | null;
  decisionNote: string; submittedAt: string; creatorName?: string;
};
const labels = {
  pending: "Pending review", approved: "Approved", changes_requested: "Changes requested", rejected: "Rejected",
};

export function CreatorReview() {
  const review = useApi<Review | null>("/creator-review");
  const { data: vault } = useApi<{ assets: Asset[] }>("/vault/assets");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setError("");
    setBusy(true);
    try {
      review.setData(await api<Review>("/creator-review", {
        method: "POST", json: { ...Object.fromEntries(data), rulesAccepted: data.has("rulesAccepted"), aiConsent: data.has("aiConsent") },
      }));
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  if (review.loading) return <PageLoader />;
  if (review.error) return <ErrorState error={review.error} retry={review.reload} />;
  const current = review.data;
  const previous = current?.answers;
  return (
    <>
      <PageHead title="Creator review" sub="Tell us what you make and share a work sample before publishing." />
      <div className="stack-lg">
        {current && <Notice tone={current.status === "rejected" ? "warning" : "info"}>
          <strong>{labels[current.status]}</strong>{current.decisionNote && <p>{current.decisionNote}</p>}
          {current.status === "approved" && <p><Link to="/app/hub">Open Creator Hub</Link></p>}
        </Notice>}
        {(!current || current.status === "rejected" || current.status === "changes_requested") && (
          <form className="card stack" onSubmit={submit}>
            {error && <Notice tone="error">{error}</Notice>}
            <Field label="What do you make or want to make?"><input name="craft" className="input" defaultValue={previous?.craft} maxLength={160} required /></Field>
            <Field label="What do you want to do on Rebook?"><input name="goal" className="input" defaultValue={previous?.goal} maxLength={240} required /></Field>
            <Field label="What would a client hire you for?"><textarea name="offer" className="input" defaultValue={previous?.offer} maxLength={500} required /></Field>
            <Field label="Work sample link" hint="Use an HTTPS link or select a file from your Vault below."><input name="sampleUrl" className="input" type="url" defaultValue={previous?.sampleUrl} maxLength={500} /></Field>
            <Field label="Vault work sample">
              <select className="input" name="assetId" defaultValue={previous?.assetId}>
                <option value="">Choose a file</option>
                {vault?.assets.map((asset) => <option key={asset.id} value={asset.id}>{asset.filename}</option>)}
              </select>
            </Field>
            <p><Link to="/app/vault">Upload a sample to your Vault</Link>. If you’re just starting out, you can submit when you have a sample ready.</p>
            <Field label="Transcript or translation (optional)" hint="For video or audio, include timestamps and the original language if you can.">
              <textarea name="transcript" className="input" defaultValue={previous?.transcript} maxLength={3500} />
            </Field>
            <label className="check">
              <input type="checkbox" name="aiConsent" />
              <span>Allow Rebook to send my uploaded video to Google Gemini for transcription, translation and suggested flags.</span>
            </label>
            {current && <Field label="Request a second review or explain your changes"><textarea name="appeal" className="input" maxLength={500} /></Field>}
            <label className="check">
              <input type="checkbox" name="rulesAccepted" required />
              <span>I won’t post hateful attacks, harassment or impersonation, and I have permission to share this work with reviewers.</span>
            </label>
            <Button type="submit" variant="primary" loading={busy}>{current ? "Submit for another review" : "Submit for review"}</Button>
          </form>
        )}
      </div>
    </>
  );
}

export function ReviewQueue() {
  const queue = useApi<Review[]>("/creator-review/queue");
  if (queue.loading) return <PageLoader />;
  if (queue.error) return <ErrorState error={queue.error} retry={queue.reload} />;
  return (
    <>
      <PageHead title="Creator review queue" sub="Check the work sample and record a decision." />
      <div className="stack-lg">
        {queue.data?.length ? queue.data.map((review) => (
          <ReviewCard key={review.id} review={review} onDecided={async () => { await queue.reload(); }} />
        )) : <p>No applications are waiting for review.</p>}
      </div>
    </>
  );
}

function ReviewCard({ review, onDecided }: { review: Review; onDecided: () => Promise<void> }) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const { answers } = review;
  const [analysis, setAnalysis] = useState(review.analysis);
  const [analyzing, setAnalyzing] = useState(false);

  async function analyze() {
    setError("");
    setAnalyzing(true);
    try {
      const result = await api<Review>(`/creator-review/queue/${review.id}/analyze`, { method: "POST" });
      setAnalysis(result.analysis);
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setAnalyzing(false);
    }
  }

  async function decide(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    setError("");
    setBusy(true);
    try {
      await api(`/creator-review/queue/${review.id}/decision`, { method: "POST", json: data });
      await onDecided();
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card stack" onSubmit={decide}>
      <h2>{review.creatorName}</h2>
      <dl>
        <dt>Content</dt><dd>{answers.craft}</dd>
        <dt>Goal</dt><dd>{answers.goal}</dd>
        <dt>Service</dt><dd>{answers.offer}</dd>
      </dl>
      {answers.sampleUrl && <a href={answers.sampleUrl} target="_blank" rel="noopener noreferrer">Open creator’s sample link</a>}
      {answers.assetId && <Button type="button" variant="secondary" onClick={async () => {
        try { await downloadFile(`/creator-review/queue/${review.id}/sample`, answers.filename || "sample"); }
        catch (failure) { setError(errorMessage(failure)); }
      }}>Download private sample</Button>}
      {answers.transcript && <div><strong>Creator-provided transcript or translation</strong><p style={{ whiteSpace: "pre-wrap" }}>{answers.transcript}</p></div>}
      {answers.aiConsent && !analysis && <Button type="button" variant="secondary" loading={analyzing} onClick={analyze}>
        Analyze video with Gemini
      </Button>}
      {analysis && <section className="stack">
        <h3>Gemini analysis</h3>
        <p className="muted">Check the original clip before recording your decision.</p>
        {analysis.length ? <ul className="list">
          {analysis.map((segment, index) => <li key={index}>
            <strong>{segment.timestamp}</strong>
            {segment.original && <p>Original: {segment.original}</p>}
            {segment.english && <p>English: {segment.english}</p>}
            {segment.uncertainty && <p>Uncertainty: {segment.uncertainty}</p>}
            {segment.flag && <Notice tone="warning">{segment.flag}</Notice>}
          </li>)}
        </ul> : <p>Gemini returned no intelligible segments. Review the clip manually.</p>}
      </section>}
      {answers.appeal && <div><strong>Note for second review</strong><p>{answers.appeal}</p></div>}
      <Field label="Decision"><select className="input" name="status" required defaultValue="">
        <option value="" disabled>Choose a decision</option>
        <option value="approved">Approve</option>
        <option value="changes_requested">Request changes</option>
        <option value="rejected">Reject</option>
      </select></Field>
      <Field label="Reason" hint="Required for changes or rejection. Include the timestamp and posting rule where applicable."><textarea name="note" className="input" maxLength={750} /></Field>
      {error && <Notice tone="error">{error}</Notice>}
      <Button type="submit" loading={busy}>Save decision</Button>
    </form>
  );
}
