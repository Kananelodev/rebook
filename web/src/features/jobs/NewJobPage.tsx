import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { api, errorMessage } from "../../lib/api.ts";
import { isManager, useAuth } from "../../lib/auth.tsx";
import { categories, provinces } from "../../lib/catalog.ts";
import { parseRand, todayIso } from "../../lib/format.ts";
import type { BriefContent, Draft, Job, TrustStatus } from "../../lib/types.ts";
import { useApi } from "../../lib/useApi.ts";
import { RoleGate } from "../../components/layout.tsx";
import { Button, Field, Notice, PageHead } from "../../components/ui.tsx";

export function NewJobPage() {
  return (
    <RoleGate allow={isManager} message="Only business accounts can post jobs.">
      <NewJobForm />
    </RoleGate>
  );
}

function NewJobForm() {
  const { me } = useAuth();
  const navigate = useNavigate();
  // A draft handed over from "Find a creator with AI".
  const draft = (useLocation().state ?? {}) as Partial<Record<"title" | "category" | "description" | "budget" | "location" | "province" | "deliverables" | "usageRights", string>>;
  const { data: trust } = useApi<TrustStatus>("/trust/me");
  const { data: drafts } = useApi<Draft<BriefContent>[]>("/studio/drafts");
  const briefs = (drafts ?? []).filter((draft) => draft.kind === "brief" && draft.status === "approved");
  const [form, setForm] = useState({
    title: "", category: "", description: "", budget: "", deadline: todayIso(14), location: "", province: "",
    deliverables: "", usageRights: "", briefId: "", ...draft,
  });
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (key: keyof typeof form) =>
    (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setForm({ ...form, [key]: event.target.value });

  function applyBrief(id: string) {
    const brief = briefs.find((draft) => draft.id === id);
    if (!brief) return setForm({ ...form, briefId: "" });
    setForm({
      ...form, briefId: id,
      title: form.title || brief.content.title,
      description: form.description || [brief.content.objective, brief.content.audience && `Audience: ${brief.content.audience}`].filter(Boolean).join("\n"),
      deliverables: form.deliverables || brief.content.deliverables.join("; "),
    });
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const budgetCents = parseRand(form.budget);
    if (!budgetCents || budgetCents <= 0) return setProblem("Enter your budget in rand, for example 1500.");
    setBusy(true);
    setProblem("");
    try {
      const { budget: _budget, briefId, ...rest } = form;
      const job = await api<Job>("/jobs", { method: "POST", json: { ...rest, budgetCents, ...(briefId ? { briefId } : {}) } });
      navigate(`/app/jobs/${job.id}`);
    } catch (failure) {
      setProblem(errorMessage(failure));
      setBusy(false);
    }
  }

  const unverified = trust && !trust.businessVerified;
  return (
    <>
      <PageHead back={{ to: "/app/jobs", label: "Jobs" }} title="Post a job" sub={`As ${me?.memberships.find((m) => m.role === "manager")?.businessName ?? "your business"}`} />
      <form className="stack-lg" onSubmit={submit} noValidate>
        {unverified && (
          <Notice tone="warning">
            Only verified businesses can post jobs, so creators know the work is real. <Link to="/app/verify">Verify your business</Link> first; a Rebook admin checks it, usually within a day.
          </Notice>
        )}
        {problem && <Notice tone="error">{problem}</Notice>}
        <section className="card stack">
          {briefs.length > 0 && (
            <Field label="Start from a brief" optional hint="Fills in the job from a brief you approved in Studio AI.">
              <select className="select" value={form.briefId} onChange={(e) => applyBrief(e.target.value)}>
                <option value="">No brief</option>
                {briefs.map((brief) => <option key={brief.id} value={brief.id}>{brief.content.title}</option>)}
              </select>
            </Field>
          )}
          <Field label="Job title"><input className="input" value={form.title} onChange={set("title")} maxLength={100} placeholder="Photos for our new valet bay" required /></Field>
          <Field label="Category">
            <select className="select" value={form.category} onChange={set("category")} required>
              <option value="">Choose a category</option>
              {categories.map((category) => <option key={category.id} value={category.id}>{category.label}</option>)}
            </select>
          </Field>
          <Field label="What do you need?" hint="The more specific, the better the applications.">
            <textarea className="textarea" value={form.description} onChange={set("description")} maxLength={2000} required
              placeholder="What it's for, the look you want, when and where the work happens." />
          </Field>
        </section>
        <section className="card stack">
          <div className="grid-2">
            <Field label="Budget" hint="Creators quote their own price; this guides them.">
              <span className="input-prefix"><span>R</span><input className="input" inputMode="decimal" value={form.budget} onChange={set("budget")} placeholder="1500" required /></span>
            </Field>
            <Field label="Deadline">
              <input className="input" type="date" min={todayIso()} value={form.deadline} onChange={set("deadline")} required />
            </Field>
            <Field label="Town or suburb" optional><input className="input" value={form.location} onChange={set("location")} maxLength={120} placeholder="Soweto" /></Field>
            <Field label="Province" optional>
              <select className="select" value={form.province} onChange={set("province")}>
                <option value="">Anywhere / remote</option>
                {provinces.map((province) => <option key={province}>{province}</option>)}
              </select>
            </Field>
          </div>
          <Field label="What you'll receive"><input className="input" value={form.deliverables} onChange={set("deliverables")} maxLength={400} placeholder="12 edited photos, 4 sized for a poster" required /></Field>
          <Field label="Usage rights" hint="Where and for how long you'll use the work.">
            <input className="input" value={form.usageRights} onChange={set("usageRights")} maxLength={300} placeholder="Social media and in-store print, 12 months" required />
          </Field>
        </section>
        <div><Button type="submit" variant="primary" loading={busy} disabled={unverified}>Post job</Button></div>
      </form>
    </>
  );
}
