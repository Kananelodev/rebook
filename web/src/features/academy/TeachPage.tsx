import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { api, downloadFile, errorMessage } from "../../lib/api.ts";
import { categories } from "../../lib/catalog.ts";
import { dateTime } from "../../lib/format.ts";
import type { Course, Submission, TeachView, Teaching } from "../../lib/types.ts";
import { useApi } from "../../lib/useApi.ts";
import { BookIcon, DownloadIcon, PlusIcon } from "../../components/icons.tsx";
import {
  Button, EmptyState, ErrorState, Field, Modal, Notice, PageHead, PageLoader, StatusChip, useToast,
} from "../../components/ui.tsx";

const statusChip: Record<string, [string, string]> = {
  draft: ["requested", "Draft"], in_review: ["accepted", "In review"], published: ["approved", "Published"], rejected: ["changes_requested", "Changes needed"],
};

/** The instructor's courses, with how many tasks are waiting for feedback. */
export function TeachPage() {
  const { data, error, loading, reload } = useApi<Teaching>("/teach/courses");
  if (loading && !data) return <PageLoader />;
  if (error && !data) return <ErrorState error={error} retry={reload} />;
  if (!data) return null;
  return (
    <>
      <PageHead title="Teach" sub="Share what you know in a free course. Learners who pass earn a badge with your name on it."
        actions={data.canTeach && <Link className="btn btn-primary btn-sm" to="/app/teach/new"><PlusIcon />New course</Link>} />
      {!data.canTeach && (
        <Notice tone="info">
          Teaching opens once your ID is verified and you've completed at least one job on Rebook, so learners know their instructor does this for a living.
          {" "}<Link to="/app/verify">Check your verification</Link>
        </Notice>
      )}
      {data.courses.length === 0 ? (
        data.canTeach && (
          <div className="card"><EmptyState icon={<BookIcon />} title="No courses yet" action={<Link className="btn btn-primary" to="/app/teach/new">Create your first course</Link>}>
            Three to six short lessons and one practical task is plenty.
          </EmptyState></div>
        )
      ) : (
        <div className="card">
          <ul className="list">
            {data.courses.map((course) => (
              <li key={course.id}>
                <Link className="list-link" to={`/app/teach/${course.id}`}>
                  <span className="grow">
                    <span className="strong">{course.title}</span><br />
                    <span className="small muted">{course.lessonCount} lessons · {course.learnerCount} learning · {course.graduateCount} passed</span>
                  </span>
                  <span className="stack-sm" style={{ alignItems: "flex-end", gap: 4 }}>
                    <StatusChip status={statusChip[course.status]![0]} label={statusChip[course.status]![1]} />
                    {course.awaitingFeedback > 0 && <span className="small strong" style={{ color: "var(--wine)" }}>{course.awaitingFeedback} to review</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

interface LessonForm { id?: string; title: string; body: string; mediaUrl: string }

/** Create or edit a course, send it for review, and give feedback on submissions. */
export function CourseEditor() {
  const { id } = useParams();
  const { data, error, loading, reload } = useApi<TeachView>(id ? `/teach/courses/${id}` : null);
  if (id && loading && !data) return <PageLoader />;
  if (id && error && !data) return <ErrorState error={error} retry={reload} />;
  return <Editor key={id ?? "new"} view={data} reload={reload} />;
}

function Editor({ view, reload }: { view?: TeachView; reload: () => void }) {
  const toast = useToast();
  const navigate = useNavigate();
  const course = view?.course;
  const editable = !course || course.status === "draft" || course.status === "rejected";
  const [form, setForm] = useState(() => ({
    title: course?.title ?? "", category: course?.category ?? "", level: course?.level ?? "beginner", summary: course?.summary ?? "",
    taskTitle: course?.task.title ?? "", taskBrief: course?.task.brief ?? "", rubric: (course?.task.rubric ?? []).join("\n"),
  }));
  const [lessons, setLessons] = useState<LessonForm[]>(() => view?.lessons.map(({ id, title, body, mediaUrl }) => ({ id, title, body, mediaUrl }))
    ?? [{ title: "", body: "", mediaUrl: "" }]);
  const [busy, setBusy] = useState("");
  const [problem, setProblem] = useState("");
  const [declaring, setDeclaring] = useState(false);
  const [declared, setDeclared] = useState(false);
  const set = (key: keyof typeof form) =>
    (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setForm({ ...form, [key]: event.target.value });

  const body = () => ({ ...form, rubric: form.rubric.split("\n").map((line) => line.trim()).filter(Boolean), lessons });

  async function save(event?: FormEvent) {
    event?.preventDefault();
    setBusy("save");
    setProblem("");
    try {
      if (course) {
        await api<Course>(`/teach/courses/${course.id}`, { method: "PUT", json: body() });
        toast("Course saved.");
        reload();
      } else {
        const created = await api<Course>("/teach/courses", { method: "POST", json: body() });
        toast("Draft saved.");
        navigate(`/app/teach/${created.id}`, { replace: true });
      }
      return true;
    } catch (failure) {
      setProblem(errorMessage(failure));
      return false;
    } finally {
      setBusy("");
    }
  }

  async function action(path: string, done: string, json?: unknown) {
    setBusy(path);
    setProblem("");
    try {
      await api(`/teach/courses/${course!.id}/${path}`, { method: "POST", ...(json ? { json } : {}) });
      toast(done);
      setDeclaring(false);
      reload();
    } catch (failure) {
      setProblem(errorMessage(failure));
      setDeclaring(false);
    } finally {
      setBusy("");
    }
  }

  return (
    <>
      <PageHead back={{ to: "/app/teach", label: "Teach" }} title={course ? course.title : "New course"}
        sub={course && <span className="row" style={{ gap: 8 }}><StatusChip status={statusChip[course.status]![0]} label={statusChip[course.status]![1]} />
          {course.status === "published" && <Link className="small tap" to={`/academy/${course.id}`}>View public page</Link>}</span>} />
      <div className="stack-lg">
        {course?.status === "rejected" && course.reviewNote && <Notice tone="warning"><strong>From the Rebook reviewer:</strong> {course.reviewNote}</Notice>}
        {course?.status === "in_review" && <Notice tone="info">A Rebook admin is reviewing this course, usually within a day. It goes public once approved.</Notice>}
        {course?.status === "published" && (
          <Notice tone="success">Your course is live. To change it, move it back to draft; it goes public again after another review.</Notice>
        )}
        {problem && <Notice tone="error">{problem}</Notice>}

        {view && view.submissions.length > 0 && <Submissions submissions={view.submissions} onReviewed={reload} />}

        {!editable && (
          <div className="row" style={{ gap: 8 }}>
            <Button loading={busy === "withdraw"} onClick={() => action("withdraw", "Moved back to draft.")}>Move back to draft to edit</Button>
          </div>
        )}
        {editable && <form className="stack-lg" onSubmit={save} noValidate>
          <fieldset className="card stack" disabled={!editable} style={{ border: 0, margin: 0 }}>
            <legend className="sr-only">About the course</legend>
            <Field label="Course title"><input className="input" value={form.title} onChange={set("title")} maxLength={100} placeholder="Product photos with your phone" /></Field>
            <div className="grid-2">
              <Field label="Category">
                <select className="select" value={form.category} onChange={set("category")}>
                  <option value="">Choose a category</option>
                  {categories.map((category) => <option key={category.id} value={category.id}>{category.label}</option>)}
                </select>
              </Field>
              <Field label="Level">
                <select className="select" value={form.level} onChange={set("level")}>
                  <option value="beginner">Beginner</option>
                  <option value="intermediate">Intermediate</option>
                </select>
              </Field>
            </div>
            <Field label="Summary" hint="One or two sentences: what learners will be able to do afterwards.">
              <textarea className="textarea" value={form.summary} onChange={set("summary")} maxLength={600} />
            </Field>
          </fieldset>

          <fieldset className="card stack" disabled={!editable} style={{ border: 0, margin: 0 }}>
            <legend className="strong" style={{ fontSize: "var(--fs-title)", fontFamily: "var(--font-display)", fontWeight: 900, padding: 0 }}>Lessons</legend>
            {lessons.map((lesson, index) => (
              <div key={lesson.id ?? index} className="lesson-edit stack-sm">
                <div className="row-between">
                  <span className="caption">LESSON {index + 1}</span>
                  {editable && lessons.length > 1 && (
                    <Button size="sm" variant="ghost" onClick={() => setLessons(lessons.filter((_, i) => i !== index))}>Remove</Button>
                  )}
                </div>
                <Field label="Title"><input className="input" value={lesson.title} maxLength={120}
                  onChange={(e) => setLessons(lessons.map((l, i) => i === index ? { ...l, title: e.target.value } : l))} /></Field>
                <Field label="Lesson text" hint="Plain text. Leave a blank line between paragraphs.">
                  <textarea className="textarea" style={{ minHeight: 160 }} value={lesson.body} maxLength={8000}
                    onChange={(e) => setLessons(lessons.map((l, i) => i === index ? { ...l, body: e.target.value } : l))} />
                </Field>
                <Field label="Video link" optional hint="An https:// link, for example to your YouTube video.">
                  <input className="input" type="url" value={lesson.mediaUrl}
                    onChange={(e) => setLessons(lessons.map((l, i) => i === index ? { ...l, mediaUrl: e.target.value } : l))} />
                </Field>
              </div>
            ))}
            {editable && lessons.length < 12 && (
              <div><Button size="sm" variant="ghost" onClick={() => setLessons([...lessons, { title: "", body: "", mediaUrl: "" }])}><PlusIcon />Add lesson</Button></div>
            )}
          </fieldset>

          <fieldset className="card stack" disabled={!editable} style={{ border: 0, margin: 0 }}>
            <legend className="strong" style={{ fontSize: "var(--fs-title)", fontFamily: "var(--font-display)", fontWeight: 900, padding: 0 }}>Practical task</legend>
            <p className="small muted" style={{ margin: 0 }}>Learners submit this to you. When you mark it passed, they earn the course badge.</p>
            <Field label="Task title"><input className="input" value={form.taskTitle} onChange={set("taskTitle")} maxLength={120} placeholder="Photograph three products" /></Field>
            <Field label="What to do"><textarea className="textarea" value={form.taskBrief} onChange={set("taskBrief")} maxLength={1500} /></Field>
            <Field label="How you'll mark it" hint="One point per line, for example: Sharp focus on the product.">
              <textarea className="textarea" value={form.rubric} onChange={set("rubric")} />
            </Field>
          </fieldset>

          <div className="row" style={{ gap: 8 }}>
            {editable && <Button type="submit" loading={busy === "save"}>{course ? "Save changes" : "Save draft"}</Button>}
            {course && editable && (
              <Button variant="primary" onClick={async () => { if (await save()) setDeclaring(true); }}>Send for review</Button>
            )}
          </div>
        </form>}
      </div>

      <Modal open={declaring} title="Send for review" onClose={() => setDeclaring(false)}>
        <div className="stack">
          <p>A Rebook admin checks every course before it goes public. Courses are free for learners.</p>
          <label className="check"><input type="checkbox" checked={declared} onChange={(e) => setDeclared(e.target.checked)} />
            <span>I made this course, or I have permission to use everything in it (text, images and linked videos).</span></label>
          <Button variant="primary" disabled={!declared} loading={busy === "submit"}
            onClick={() => action("submit", "Sent for review.", { rightsDeclared: true })}>Send for review</Button>
        </div>
      </Modal>
    </>
  );
}

function Submissions({ submissions, onReviewed }: { submissions: Submission[]; onReviewed: () => void }) {
  const waiting = submissions.filter((submission) => submission.status === "submitted").length;
  return (
    <section className="card stack" aria-labelledby="subs-heading">
      <h2 id="subs-heading" style={{ margin: 0 }}>Practical tasks {waiting > 0 && <span className="subtle" style={{ fontWeight: 500 }}>· {waiting} waiting</span>}</h2>
      <ul className="list">{submissions.map((submission) => <SubmissionRow key={submission.id} submission={submission} onReviewed={onReviewed} />)}</ul>
    </section>
  );
}

function SubmissionRow({ submission, onReviewed }: { submission: Submission; onReviewed: () => void }) {
  const toast = useToast();
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState("");
  const [isImage, setIsImage] = useState(true);
  useEffect(() => setIsImage(true), [submission.updatedAt]);

  async function decide(decision: "passed" | "needs_work") {
    setBusy(decision);
    try {
      await api(`/teach/submissions/${submission.id}/review`, { method: "POST", json: { decision, feedback } });
      toast(decision === "passed" ? `${submission.learnerName} passed. Their badge is live.` : "Feedback sent.");
      onReviewed();
    } catch (failure) {
      toast(errorMessage(failure), "error");
    } finally {
      setBusy("");
    }
  }

  const label = { submitted: ["requested", "Waiting"], passed: ["approved", "Passed"], needs_work: ["changes_requested", "Needs work"] }[submission.status];
  return (
    <li className="stack-sm">
      <div className="row-between">
        <span className="strong">{submission.learnerName}</span>
        <StatusChip status={label[0]!} label={label[1]} />
      </div>
      <span className="subtle">{dateTime(submission.updatedAt)}</span>
      {isImage && (
        <img className="submission-preview" src={`/api/academy/submissions/${submission.id}/preview?v=${encodeURIComponent(submission.updatedAt)}`} alt={`Task from ${submission.learnerName}`}
          onError={() => setIsImage(false)} />
      )}
      {submission.note && <p className="small" style={{ margin: 0 }}>"{submission.note}"</p>}
      <div><Button size="sm" variant="ghost" onClick={() => downloadFile(`/academy/submissions/${submission.id}/file`, "submission").catch((e) => toast(errorMessage(e), "error"))}>
        <DownloadIcon />Download
      </Button></div>
      {submission.status === "submitted" ? (
        <div className="stack-sm">
          <Field label="Feedback" hint="Required for Needs work. Be specific and kind.">
            <textarea className="textarea" value={feedback} maxLength={1500} onChange={(e) => setFeedback(e.target.value)} />
          </Field>
          <div className="row" style={{ gap: 8 }}>
            <Button size="sm" variant="primary" loading={busy === "passed"} onClick={() => decide("passed")}>Mark passed</Button>
            <Button size="sm" loading={busy === "needs_work"} disabled={!feedback.trim()} onClick={() => decide("needs_work")}>Needs work</Button>
          </div>
        </div>
      ) : submission.feedback && <p className="review-reply" style={{ margin: 0 }}>{submission.feedback}</p>}
    </li>
  );
}
