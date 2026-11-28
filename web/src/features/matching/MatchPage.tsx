import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { api, errorMessage } from "../../lib/api.ts";
import { isManager, useAuth } from "../../lib/auth.tsx";
import { categories, provinces } from "../../lib/catalog.ts";
import { parseRand } from "../../lib/format.ts";
import type { MatchResult } from "../../lib/types.ts";
import { Sparkle } from "../../components/brand.tsx";
import { Button, Field, Notice, PageHead } from "../../components/ui.tsx";
import { MatchList } from "./Suggestions.tsx";

/** "Find a creator with AI": describe the need, get verified creators who fit, and (for businesses) a job post to publish. */
export function MatchPage() {
  const { me } = useAuth();
  const navigate = useNavigate();
  const manager = isManager(me);
  const [form, setForm] = useState({ text: "", category: "", province: "", budget: "" });
  const [result, setResult] = useState<MatchResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const set = (key: keyof typeof form) =>
    (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setForm({ ...form, [key]: event.target.value });

  async function submit(event: FormEvent) {
    event.preventDefault();
    const budgetCents = form.budget.trim() ? parseRand(form.budget) : undefined;
    if (form.budget.trim() && !budgetCents) return setProblem("Enter your budget in rand, for example 1500, or leave it empty.");
    setBusy(true);
    setProblem("");
    try {
      setResult(await api<MatchResult>("/match", {
        method: "POST", json: { text: form.text, category: form.category, province: form.province, ...(budgetCents ? { budgetCents } : {}) },
      }));
    } catch (failure) {
      setProblem(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  function postAsJob() {
    const job = result?.job;
    navigate("/app/jobs/new", {
      state: {
        ...(job ? { title: job.title, description: job.description, deliverables: job.deliverables, usageRights: job.usageRights } : {}),
        category: form.category, province: form.province, budget: form.budget,
      },
    });
  }

  return (
    <>
      <PageHead title="Find a creator with AI" sub="Describe the work in your own words. Rebook suggests verified local creators who fit, and tells you why." />
      <div className="stack-lg">
        <form className="card stack" onSubmit={submit} noValidate>
          {problem && <Notice tone="error">{problem}</Notice>}
          <Field label="What do you need?" hint="What it's for, where, and the look or feel you want.">
            <textarea className="textarea" value={form.text} onChange={set("text")} maxLength={1000}
              placeholder="Photos of our new salon for Instagram and a poster in the window. Bright and welcoming." />
          </Field>
          <div className="grid-2">
            <Field label="Category" optional>
              <select className="select" value={form.category} onChange={set("category")}>
                <option value="">Not sure</option>
                {categories.map((category) => <option key={category.id} value={category.id}>{category.label}</option>)}
              </select>
            </Field>
            <Field label="Province" optional>
              <select className="select" value={form.province} onChange={set("province")}>
                <option value="">Anywhere</option>
                {provinces.map((province) => <option key={province}>{province}</option>)}
              </select>
            </Field>
            <Field label="Budget" optional>
              <span className="input-prefix"><span>R</span><input className="input" inputMode="decimal" value={form.budget} onChange={set("budget")} placeholder="1500" /></span>
            </Field>
          </div>
          <div><Button type="submit" variant="primary" loading={busy} disabled={!form.text.trim() && !form.category}>Suggest creators <Sparkle size={16} /></Button></div>
          <p className="small muted" style={{ margin: 0 }}>AI suggests; it never sets prices or books anyone. Only ID-verified creators are suggested.</p>
        </form>

        {result && (
          <section className="card stack" aria-labelledby="results-heading">
            <h2 id="results-heading" style={{ margin: 0 }}>Creators who fit</h2>
            <MatchList result={result} action={(match) => <Link className="btn btn-secondary btn-sm" to={`/c/${match.handle}`}>View and book</Link>} />
          </section>
        )}

        {result?.job && manager && (
          <section className="card stack" aria-labelledby="draft-heading">
            <h2 id="draft-heading" style={{ margin: 0 }}>Or post it as a job</h2>
            <p className="muted" style={{ margin: 0 }}>We drafted a job post from your description. Edit it, add your deadline, and verified creators can apply with their price.</p>
            <div className="ledger">
              <div><span>Title</span><span className="strong">{result.job.title}</span></div>
              {result.job.deliverables && <div><span>Deliverables</span><span>{result.job.deliverables}</span></div>}
            </div>
            <div><Button onClick={postAsJob}>Edit and post job</Button></div>
          </section>
        )}
      </div>
    </>
  );
}
