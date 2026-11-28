import { useState } from "react";
import { Link } from "react-router";
import { api, errorMessage } from "../../lib/api.ts";
import { money } from "../../lib/format.ts";
import type { Match, MatchResult } from "../../lib/types.ts";
import { Avatar } from "../../components/Avatar.tsx";
import { Sparkle } from "../../components/brand.tsx";
import { Button, EmptyState, Notice, Rating, useToast, VerifiedBadge } from "../../components/ui.tsx";

/** "Suggested creators" on a job: AI-ranked, verified creators who haven't applied, with an invite button. */
export function Suggestions({ jobId }: { jobId: string }) {
  const toast = useToast();
  const [result, setResult] = useState<MatchResult | null>(null);
  const [busy, setBusy] = useState("");
  const [problem, setProblem] = useState("");

  async function load() {
    setBusy("load");
    setProblem("");
    try {
      setResult(await api<MatchResult>(`/jobs/${jobId}/suggestions`, { method: "POST" }));
    } catch (failure) {
      setProblem(errorMessage(failure));
    } finally {
      setBusy("");
    }
  }

  async function invite(match: Match) {
    setBusy(match.handle);
    try {
      await api(`/jobs/${jobId}/invites`, { method: "POST", json: { handle: match.handle } });
      toast(`${match.displayName} is invited to apply.`);
      setResult((current) => current && { ...current, matches: current.matches.map((m) => m.handle === match.handle ? { ...m, invited: true } : m) });
    } catch (failure) {
      toast(errorMessage(failure), "error");
    } finally {
      setBusy("");
    }
  }

  return (
    <section className="card stack" aria-labelledby="suggest-heading">
      <div className="row-between">
        <h2 id="suggest-heading" style={{ margin: 0 }}>Suggested creators</h2>
        {result && <Button size="sm" variant="ghost" loading={busy === "load"} onClick={load}>Refresh</Button>}
      </div>
      {!result ? (
        <>
          <p className="muted" style={{ margin: 0 }}>Rebook AI looks at verified creators' categories, location, reviews, jobs done and prices, and explains who fits this job. You decide who to invite.</p>
          {problem && <Notice tone="error">{problem}</Notice>}
          <div><Button variant="primary" loading={busy === "load"} onClick={load}>Suggest creators <Sparkle size={16} /></Button></div>
        </>
      ) : <MatchList result={result} action={(match) => match.invited
        ? <span className="chip chip-success">Invited</span>
        : <Button size="sm" loading={busy === match.handle} onClick={() => invite(match)}>Invite to apply</Button>} />}
    </section>
  );
}

/** A ranked list of matches with the reason for each. Shared by job suggestions and "Find a creator with AI". */
export function MatchList({ result, action }: { result: MatchResult; action?: (match: Match) => React.ReactNode }) {
  if (result.matches.length === 0) {
    return <EmptyState title="No verified creators fit yet">Try another category or province, or browse the <Link to="/creators">directory</Link>.</EmptyState>;
  }
  return (
    <div className="stack">
      {result.notice && <p className="small muted" style={{ margin: 0 }}>{result.notice}</p>}
      {result.source === "ai" && <p className="meta muted" style={{ margin: 0 }}>Ranked by Rebook AI from each creator's public profile</p>}
      <ol className="matches">
        {result.matches.map((match) => (
          <li key={match.handle} className="match">
            <Avatar name={match.displayName} src={match.avatarUrl} small />
            <div className="grow stack-sm" style={{ gap: 4 }}>
              <span className="row" style={{ gap: 8 }}>
                <Link className="strong" to={`/c/${match.handle}`}>{match.displayName}</Link>
                <VerifiedBadge verified={match.idVerified} />
              </span>
              <span className="row small" style={{ gap: 10 }}>
                <Rating value={match.rating} count={match.reviewCount} />
                {match.fromPriceCents !== null && <span className="muted">From {money(match.fromPriceCents)}</span>}
              </span>
              <p className={result.source === "ai" ? "match-reason" : "match-facts"}>{match.reason}</p>
              {action && <div className="row" style={{ gap: 8 }}>{action(match)}</div>}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
