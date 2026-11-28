import { useState } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router";
import { api, errorMessage } from "../../lib/api.ts";
import { safeNext, useAuth } from "../../lib/auth.tsx";
import type { Me } from "../../lib/types.ts";
import terms from "../../../../docs/rebook/terms-and-conditions.md?raw";
import { Button, Notice, PageLoader } from "../../components/ui.tsx";

const [title, ...sections] = terms.trim().split(/\n\n(?=## )/);

export function TermsPage({ children }: { children?: React.ReactNode }) {
  return (
    <article className="container stack-lg" style={{ maxWidth: 760, paddingBlock: 48 }}>
      <h1>{title.replace(/^# /, "")}</h1>
      <Notice tone="warning">These terms apply to the hackathon demo. Production terms are pending.</Notice>
      {sections.map((section) => {
        const [heading, body] = section.split(/\n\n(.+)/s);
        return (
          <section className="stack" key={heading}>
            <h2>{heading.replace(/^## /, "")}</h2>
            {body.split("\n\n").map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
          </section>
        );
      })}
      {children}
    </article>
  );
}

export function AcceptTermsPage() {
  const { me, loading, setMe } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const next = safeNext(params.get("next"));
  const version = me?.requiredTermsVersion;

  if (loading) return <PageLoader />;
  if (!me) return <Navigate to="/" replace />;
  if (!version) return <Navigate to={next === "/terms/accept" ? "/app" : next} replace />;

  async function choose(agree: boolean) {
    setError("");
    setBusy(true);
    try {
      if (agree) {
        const account = await api<Me>("/auth/terms", { method: "POST", json: { agreed: true, version } });
        setMe(account);
      } else {
        await api("/auth/signout", { method: "POST" });
        setMe(null);
        navigate("/", { replace: true });
      }
    } catch (failure) {
      setError(errorMessage(failure));
      setBusy(false);
    }
  }

  return (
    <TermsPage>
      <section className="card stack">
        <h2>Do you agree to the Rebook demo terms?</h2>
        <p>To enter your workspace, choose I agree. If you decline, you’ll be signed out.</p>
        {error && <Notice tone="error">{error}</Notice>}
        <div className="row">
          <Button type="button" variant="primary" disabled={busy} onClick={() => { void choose(true); }}>I agree</Button>
          <Button type="button" variant="secondary" disabled={busy} onClick={() => { void choose(false); }}>Decline and exit</Button>
        </div>
      </section>
    </TermsPage>
  );
}
