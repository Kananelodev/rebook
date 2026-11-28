import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { api, errorMessage } from "../../lib/api.ts";
import { isCreator, isManager, useAuth } from "../../lib/auth.tsx";
import { dateTime } from "../../lib/format.ts";
import type { Draft } from "../../lib/types.ts";
import { useApi } from "../../lib/useApi.ts";
import { RoleGate } from "../../components/layout.tsx";
import { SparklesIcon } from "../../components/icons.tsx";
import { Button, EmptyState, ErrorState, Field, Notice, StatusChip } from "../../components/ui.tsx";
import { Sparkle } from "../../components/brand.tsx";

const platformOptions = ["Instagram", "TikTok", "YouTube", "Facebook", "LinkedIn", "X"];

export function StudioPage() {
  const { me } = useAuth();
  return (
    <RoleGate allow={(user) => isCreator(user) || isManager(user)} message="Studio AI is for creators and business managers.">
      <Studio kind={isCreator(me) ? "production_plan" : "brief"} />
    </RoleGate>
  );
}

function Studio({ kind }: { kind: "production_plan" | "brief" }) {
  const { config } = useAuth();
  const { data, error, reload } = useApi<Draft[]>("/studio/drafts");
  const creator = kind === "production_plan";
  return (
    <>
      <StudioHeader
        title={creator ? ["STU", "DIO"] : ["BRI", "EFS"]}
        tagline={creator ? "from idea to a plan you can shoot" : "say what you need, get a brief a creator can follow"}
      />
      <div className="stack-lg">
        {!config.aiEnabled && (
          <Notice tone="warning">AI is turned off right now, so you'll get an editable template built from your answers. Everything else works the same.</Notice>
        )}
        {creator ? <PlanForm /> : <BriefForm />}
        <section className="card" aria-labelledby="drafts-heading">
          <h2 id="drafts-heading">{creator ? "Your plans" : "Your briefs"}</h2>
          {error && <ErrorState error={error} retry={reload} />}
          {data && data.length === 0 && <EmptyState icon={<SparklesIcon />} title="Nothing here yet">Your drafts will appear here.</EmptyState>}
          {data && data.length > 0 && (
            <ul className="list">
              {data.map((draft) => (
                <li key={draft.id}>
                  <Link className="list-link" to={`/app/studio/${draft.id}`}>
                    <span className="grow">
                      <span className="strong">{draft.content.title}</span><br />
                      <span className="small muted">{draft.source === "ai" ? "AI draft" : "Template"} · updated {dateTime(draft.updatedAt)}</span>
                    </span>
                    <StatusChip status={draft.status} label={draft.status === "approved" ? "Approved" : "Draft"} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}

/** The sky poster header from the brand screens: white solid/outline title, serif tagline, optional request bubble. */
export function StudioHeader({ title, tagline, request, meta }:
  { title: [string, string]; tagline: string; request?: string; meta?: React.ReactNode }) {
  return (
    <section className="tile tile-sky poster-light" style={{ position: "relative", padding: "20px 20px 22px", marginBottom: 24, overflow: "hidden" }}>
      <span className="meta" aria-hidden="true" style={{ position: "absolute", right: 8, top: 96, writingMode: "vertical-rl" }}>rebook · studio ai</span>
      <h1 className="poster" style={{ fontSize: "clamp(48px, 13vw, 64px)", color: "var(--white)" }} aria-label={title.join("")}>
        <span aria-hidden="true">{title[0]}</span><span className="outline" aria-hidden="true">{title[1]}</span>
      </h1>
      <div className="row" style={{ marginTop: 4, gap: 10 }}><p className="serif-lg">{tagline}</p>{meta}</div>
      {request && (
        <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 16 }}>
          <p className="bubble bubble-ink bubble-right" style={{ maxWidth: 300, marginRight: 14 }}>{request}</p>
        </div>
      )}
      <Sparkle size={30} color="var(--wine)" style={{ position: "absolute", right: 20, top: 44 }} />
    </section>
  );
}

function useCreate(kind: "production_plan" | "brief") {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function create(input: Record<string, unknown>) {
    setBusy(true);
    setError("");
    try {
      const draft = await api<Draft>("/studio/drafts", { method: "POST", json: { kind, input } });
      navigate(`/app/studio/${draft.id}`);
    } catch (failure) {
      setError(errorMessage(failure));
      setBusy(false);
    }
  }
  return { busy, error, create };
}

function PlanForm() {
  const { busy, error, create } = useCreate("production_plan");
  const [form, setForm] = useState({ project: "", goal: "", budget: "", equipment: "", audience: "" });
  const [platforms, setPlatforms] = useState<string[]>(["Instagram", "TikTok"]);
  const set = (key: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [key]: event.target.value });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void create({ ...form, platforms });
  };
  return (
    <form className="card stack" onSubmit={submit}>
      <h2 style={{ margin: 0 }}>New production plan</h2>
      {error && <Notice tone="error">{error}</Notice>}
      <Field label="What are you making?"><input className="input" value={form.project} onChange={set("project")} maxLength={200} placeholder="A podcast episode about starting a side hustle" required /></Field>
      <Field label="What should it achieve?"><input className="input" value={form.goal} onChange={set("goal")} maxLength={300} placeholder="Grow listeners and get one sponsor enquiry" required /></Field>
      <div className="grid-2">
        <Field label="Budget" optional><input className="input" value={form.budget} onChange={set("budget")} maxLength={80} placeholder="R500" /></Field>
        <Field label="Equipment" optional><input className="input" value={form.equipment} onChange={set("equipment")} maxLength={300} placeholder="Smartphone and two mics" /></Field>
      </div>
      <Field label="Who is it for?" optional><input className="input" value={form.audience} onChange={set("audience")} maxLength={200} placeholder="Young professionals in Gauteng" /></Field>
      <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="strong small" style={{ marginBottom: 8 }}>Where will you publish it?</legend>
        <div className="pills">
          {platformOptions.map((platform) => (
            <label key={platform} className="pill-toggle">
              <input type="checkbox" checked={platforms.includes(platform)} onChange={(e) =>
                setPlatforms(e.target.checked ? [...platforms, platform] : platforms.filter((p) => p !== platform))} />
              {platform}
            </label>
          ))}
        </div>
      </fieldset>
      <div><Button type="submit" variant="primary" loading={busy}><SparklesIcon />{busy ? "Drafting…" : "Draft my plan"}</Button></div>
      <p className="subtle">You'll review and edit everything before approving. Studio AI never sets prices or fees.</p>
    </form>
  );
}

function BriefForm() {
  const { busy, error, create } = useCreate("brief");
  const [form, setForm] = useState({ product: "", goal: "", audience: "", deliverables: "", timeline: "", location: "" });
  const set = (key: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [key]: event.target.value });
  return (
    <form className="card stack" onSubmit={(event) => { event.preventDefault(); void create(form); }}>
      <h2 style={{ margin: 0 }}>New brief</h2>
      {error && <Notice tone="error">{error}</Notice>}
      <Field label="What do you want to promote?"><input className="input" value={form.product} onChange={set("product")} maxLength={200} placeholder="Our new weekend car wash special" required /></Field>
      <Field label="What should it achieve?"><input className="input" value={form.goal} onChange={set("goal")} maxLength={300} placeholder="More customers on Saturday mornings" required /></Field>
      <div className="grid-2">
        <Field label="Audience" optional><input className="input" value={form.audience} onChange={set("audience")} maxLength={200} /></Field>
        <Field label="Deliverables" optional hint="Separate with commas."><input className="input" value={form.deliverables} onChange={set("deliverables")} maxLength={300} placeholder="10 photos, 1 short video" /></Field>
        <Field label="Timeline" optional><input className="input" value={form.timeline} onChange={set("timeline")} maxLength={120} placeholder="Within 2 weeks" /></Field>
        <Field label="Location" optional><input className="input" value={form.location} onChange={set("location")} maxLength={120} /></Field>
      </div>
      <div><Button type="submit" variant="primary" loading={busy}><SparklesIcon />{busy ? "Drafting…" : "Draft my brief"}</Button></div>
    </form>
  );
}
