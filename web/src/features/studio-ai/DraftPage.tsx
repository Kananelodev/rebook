import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { api, errorMessage, saveBlob } from "../../lib/api.ts";
import { dateTime } from "../../lib/format.ts";
import type { BriefContent, Draft, PlanContent } from "../../lib/types.ts";
import { useApi } from "../../lib/useApi.ts";
import { DownloadIcon, PlusIcon } from "../../components/icons.tsx";
import { Button, CopyButton, ErrorState, Field, Notice, PageLoader, StatusChip, useToast } from "../../components/ui.tsx";
import { StudioHeader } from "./StudioPage.tsx";
import { Sparkle } from "../../components/brand.tsx";

export function DraftPage() {
  const { id = "" } = useParams();
  const { data, error, loading, reload, setData } = useApi<Draft>(`/studio/drafts/${id}`);
  const toast = useToast();
  const navigate = useNavigate();
  const [content, setContent] = useState<PlanContent | BriefContent | null>(null);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState("");

  useEffect(() => {
    if (data) setContent(data.content);
  }, [data]);

  if (loading && !data) return <PageLoader />;
  if (error) return <ErrorState error={error} retry={reload} />;
  if (!data || !content) return null;

  const editable = data.status === "draft";
  const dirty = JSON.stringify(content) !== JSON.stringify(data.content);
  const isPlan = data.kind === "production_plan";

  async function save(): Promise<boolean> {
    setSaving(true);
    setProblem("");
    try {
      setData(await api<Draft>(`/studio/drafts/${id}`, { method: "PUT", json: { content } }));
      return true;
    } catch (failure) {
      setProblem(errorMessage(failure));
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function approve() {
    if (dirty && !(await save())) return;
    try {
      setData(await api<Draft>(`/studio/drafts/${id}/approve`, { method: "POST" }));
      toast(isPlan ? "Plan approved." : "Brief approved. You can attach it when you book a creator.");
    } catch (failure) {
      toast(errorMessage(failure), "error");
    }
  }

  return (
    <>
      <Link className="back" to="/app/studio">← {isPlan ? "Studio AI" : "Briefs"}</Link>
      <StudioHeader title={isPlan ? ["STU", "DIO"] : ["BRI", "EFS"]}
        tagline={isPlan ? "from idea to a plan you can shoot" : "a brief a creator can follow"}
        request={requestText(data)}
        meta={<StatusChip status={data.status} label={data.status === "approved" ? "Approved" : "Draft"} />} />
      <div className="row-between" style={{ marginBottom: 16 }}>
        <div>
          <h2>{content.title || "Untitled"}</h2>
          <p className="meta muted" style={{ marginTop: 6 }}>{data.source === "ai" ? "AI draft" : "Template"} · {data.approvedAt ? `approved ${dateTime(data.approvedAt)}` : `updated ${dateTime(data.updatedAt)}`}</p>
        </div>
        {!editable && (isPlan ? (
          <Button variant="primary" onClick={() => downloadPack(content as PlanContent)}><DownloadIcon />Publishing pack</Button>
        ) : (
          <Link className="btn btn-primary" to="/creators">Book a creator with this brief</Link>
        ))}
      </div>
      <div className="stack-lg">
        {data.notice && editable && <Notice tone={data.source === "ai" ? "info" : "warning"}>{data.notice}</Notice>}
        {!editable && <Notice tone="success">Approved. Approved drafts are locked so everyone works from the same version. Start a new draft to make changes.</Notice>}
        {problem && <Notice tone="error">{problem}</Notice>}
        {isPlan && <PlanSummary plan={content as PlanContent} />}
        {isPlan
          ? <PlanEditor content={content as PlanContent} onChange={setContent} editable={editable} />
          : <BriefEditor content={content as BriefContent} onChange={setContent} editable={editable} />}
        {editable && (
          <div className="stack-sm">
            <div className="cta-bar" style={{ marginTop: 0 }}>
              <Button onClick={save} disabled={!dirty} loading={saving}>{dirty ? "Save edits" : "Saved"}</Button>
              <Button variant="primary" onClick={approve} style={{ flex: 1.4 }}>Approve {isPlan ? "plan" : "brief"}</Button>
            </div>
            <Button variant="ghost" onClick={async () => {
              await api(`/studio/drafts/${id}`, { method: "DELETE" }).catch(() => {});
              navigate("/app/studio");
            }}>Delete draft</Button>
          </div>
        )}
      </div>
    </>
  );
}

/** The comp's compact "draft plan" card: the whole plan in five numbered lines, built from its own content. */
function PlanSummary({ plan }: { plan: PlanContent }) {
  const rows: [string, string][] = [
    ["The idea", plan.summary],
    ["Shoot", `${plan.checklist.length} checks on your list · ${plan.schedule.length}-step schedule`],
    ["Clips", plan.clipIdeas[0] ?? "Three short clips from the main piece"],
    ["Publish", plan.captions.map((caption) => caption.platform).join(", ") + " captions ready to copy"],
    ["Protect", "Save the raw files to your Vault before you post"],
  ];
  return (
    <section className="card stack-sm" aria-label="Plan summary">
      <p className="row meta muted" style={{ gap: 8 }}><Sparkle size={16} color="var(--wine)" />Draft plan · you approve</p>
      <ol className="list" style={{ marginTop: 4 }}>
        {rows.map(([title, text], index) => (
          <li key={title} style={{ display: "flex", gap: 12, padding: "10px 0" }}>
            <span className="meta" style={{ color: "var(--wine)", fontWeight: 700, width: 22, flex: "none", fontSize: "var(--fs-micro)" }}>{String(index + 1).padStart(2, "0")}</span>
            <span><span className="strong">{title}</span><br /><span className="small muted">{text}</span></span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** The original ask, in the creator's words, for the request bubble. */
function requestText(draft: Draft): string {
  const input = draft.input as Record<string, string | string[]>;
  const sentence = (value: unknown) => String(value ?? "").trim().replace(/\.+$/, "");
  const part = (value: unknown, prefix = "") => (sentence(value) ? ` ${prefix}${sentence(value)}.` : "");
  return draft.kind === "production_plan"
    ? `${sentence(input.project)}.${part(input.goal, "Goal: ")}${part(input.budget, "Budget: ")}${part(input.equipment, "Kit: ")}`.trim()
    : `${sentence(input.product)}.${part(input.goal, "Goal: ")}${part(input.timeline)}`.trim();
}

function downloadPack(plan: PlanContent) {
  const text = [
    plan.title, "=".repeat(plan.title.length), "", plan.summary, "",
    "CLIP IDEAS", ...plan.clipIdeas.map((idea, index) => `${index + 1}. ${idea}`), "",
    ...plan.captions.flatMap((caption) => [`${caption.platform.toUpperCase()} CAPTION`, caption.text, ""]),
    "Generated with Rebook Studio and approved by the creator. Nothing has been posted automatically.",
  ].join("\n");
  saveBlob(new Blob([text], { type: "text/plain;charset=utf-8" }), `${plan.title.replace(/[^\w-]+/g, "-").toLowerCase()}-publishing-pack.txt`);
}

// ---------- Editors ----------

function TextField({ label, value, onChange, editable, multiline, max }:
  { label: string; value: string; onChange: (value: string) => void; editable: boolean; multiline?: boolean; max: number }) {
  if (!editable) return <div className="stack-sm"><span className="caption">{label.toUpperCase()}</span><p style={{ whiteSpace: "pre-line" }}>{value}</p></div>;
  return (
    <Field label={label}>
      {multiline
        ? <textarea className="textarea" value={value} maxLength={max} onChange={(e) => onChange(e.target.value)} />
        : <input className="input" value={value} maxLength={max} onChange={(e) => onChange(e.target.value)} />}
    </Field>
  );
}

/** A list edited one item per line. */
function ListField({ label, items, onChange, editable, numbered, bare }:
  { label: string; items: string[]; onChange: (items: string[]) => void; editable: boolean; numbered?: boolean; bare?: boolean }) {
  const [text, setText] = useState(items.join("\n"));
  const joined = items.join("\n");
  const clean = (value: string) => value.split("\n").map((line) => line.trim()).filter(Boolean).join("\n");
  useEffect(() => {
    // Only sync from outside changes; keep the user's in-progress blank lines while typing.
    setText((current) => (clean(current) === joined ? current : joined));
  }, [joined]);
  if (!editable) {
    const Tag = numbered ? "ol" : "ul";
    return (
      <div className="stack-sm">{!bare && <span className="caption">{label.toUpperCase()}</span>}
        <Tag style={{ margin: 0, paddingLeft: 20 }} className="stack-sm">{items.map((item) => <li key={item}>{item}</li>)}</Tag></div>
    );
  }
  return (
    <Field label={label} hint="One item per line.">
      <textarea className="textarea" value={text} rows={Math.max(3, items.length + 1)}
        onChange={(e) => {
          setText(e.target.value);
          onChange(e.target.value.split("\n").map((line) => line.trim()).filter(Boolean));
        }} />
    </Field>
  );
}

function PlanEditor({ content, onChange, editable }: { content: PlanContent; onChange: (c: PlanContent) => void; editable: boolean }) {
  const set = <K extends keyof PlanContent>(key: K) => (value: PlanContent[K]) => onChange({ ...content, [key]: value });
  return (
    <>
      <section className="card stack">
        <TextField label="Title" value={content.title} onChange={set("title")} editable={editable} max={120} />
        <TextField label="Summary" value={content.summary} onChange={set("summary")} editable={editable} multiline max={600} />
      </section>
      <div className="grid-2">
        <section className="card stack"><h2 style={{ margin: 0 }}>Outline</h2>
          <ListField label="Steps" bare items={content.outline} onChange={set("outline")} editable={editable} numbered /></section>
        <section className="card stack"><h2 style={{ margin: 0 }}>Shot and audio checklist</h2>
          <ListField label="Checklist" bare items={content.checklist} onChange={set("checklist")} editable={editable} /></section>
      </div>
      <section className="card stack">
        <h2 style={{ margin: 0 }}>Schedule</h2>
        {content.schedule.map((step, index) => (
          <div key={index} className="row" style={{ alignItems: "stretch" }}>
            {editable ? (
              <>
                <input className="input" style={{ maxWidth: 120 }} aria-label="When" value={step.when} maxLength={60}
                  onChange={(e) => set("schedule")(content.schedule.map((s, i) => i === index ? { ...s, when: e.target.value } : s))} />
                <input className="input grow" aria-label="Task" value={step.task} maxLength={200}
                  onChange={(e) => set("schedule")(content.schedule.map((s, i) => i === index ? { ...s, task: e.target.value } : s))} />
                <Button size="sm" variant="ghost" onClick={() => set("schedule")(content.schedule.filter((_, i) => i !== index))}>Remove</Button>
              </>
            ) : <p><span className="strong">{step.when}:</span> {step.task}</p>}
          </div>
        ))}
        {editable && content.schedule.length < 14 && (
          <div><Button size="sm" variant="ghost" onClick={() => set("schedule")([...content.schedule, { when: `Day ${content.schedule.length + 1}`, task: "" }])}><PlusIcon />Add step</Button></div>
        )}
      </section>
      <section className="card stack">
        <h2 style={{ margin: 0 }}>Short-form clip ideas</h2>
        <ListField label="Clip ideas" bare items={content.clipIdeas} onChange={set("clipIdeas")} editable={editable} numbered />
      </section>
      <section className="card stack">
        <h2 style={{ margin: 0 }}>Captions</h2>
        <p className="subtle" style={{ marginTop: -8 }}>Nothing is posted automatically. Copy each caption when you publish.</p>
        {content.captions.map((caption, index) => (
          <div key={caption.platform + index} className="stack-sm">
            <div className="row-between">
              <span className="strong">{caption.platform}</span>
              <CopyButton size="sm" text={caption.text} />
            </div>
            {editable ? (
              <textarea className="textarea" aria-label={`${caption.platform} caption`} value={caption.text} maxLength={2200}
                onChange={(e) => set("captions")(content.captions.map((c, i) => i === index ? { ...c, text: e.target.value } : c))} />
            ) : <p style={{ whiteSpace: "pre-line" }} className="card card-tight">{caption.text}</p>}
          </div>
        ))}
      </section>
    </>
  );
}

function BriefEditor({ content, onChange, editable }: { content: BriefContent; onChange: (c: BriefContent) => void; editable: boolean }) {
  const set = <K extends keyof BriefContent>(key: K) => (value: BriefContent[K]) => onChange({ ...content, [key]: value });
  return (
    <section className="card stack">
      <TextField label="Title" value={content.title} onChange={set("title")} editable={editable} max={120} />
      <TextField label="Objective" value={content.objective} onChange={set("objective")} editable={editable} multiline max={600} />
      <TextField label="Audience" value={content.audience} onChange={set("audience")} editable={editable} max={300} />
      <ListField label="Key messages" items={content.keyMessages} onChange={set("keyMessages")} editable={editable} />
      <ListField label="Deliverables" items={content.deliverables} onChange={set("deliverables")} editable={editable} />
      <ListField label="Must-haves" items={content.mandatories} onChange={set("mandatories")} editable={editable} />
      <TextField label="Timeline" value={content.timeline} onChange={set("timeline")} editable={editable} max={200} />
    </section>
  );
}
