import { useState } from "react";
import { api, errorMessage } from "../../lib/api.ts";
import { isAdmin } from "../../lib/auth.tsx";
import { categoryLabel } from "../../lib/catalog.ts";
import { dateTime } from "../../lib/format.ts";
import type { Course, CourseView } from "../../lib/types.ts";
import { useApi } from "../../lib/useApi.ts";
import { RoleGate } from "../../components/layout.tsx";
import { ExternalIcon, GradCapIcon } from "../../components/icons.tsx";
import { Button, EmptyState, ErrorState, Field, Notice, PageHead, PageLoader, useToast } from "../../components/ui.tsx";

export function CourseReviewPage() {
  return (
    <RoleGate allow={isAdmin} message="Only Rebook admins can review courses.">
      <Queue />
    </RoleGate>
  );
}

function Queue() {
  const [tab, setTab] = useState<"in_review" | "published" | "rejected">("in_review");
  const { data, error, loading, reload } = useApi<Course[]>(`/admin/courses?status=${tab}`);
  return (
    <>
      <PageHead title="Courses" sub="Check each course before it goes public: accurate, safe, useful, and the instructor's own material." />
      <div className="tabs" role="tablist">
        {([["in_review", "Waiting"], ["published", "Published"], ["rejected", "Changes needed"]] as const).map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}>{label}</button>
        ))}
      </div>
      {error && <ErrorState error={error} retry={reload} />}
      {loading && !data ? <PageLoader /> : data && data.length === 0 ? (
        <div className="card"><EmptyState icon={<GradCapIcon />} title={tab === "in_review" ? "No courses waiting for review" : "Nothing here"} /></div>
      ) : (
        <div className="stack">{data?.map((course) => <CourseReview key={course.id} course={course} onDecided={reload} />)}</div>
      )}
      <GrantInstructor />
    </>
  );
}

function CourseReview({ course, onDecided }: { course: Course; onDecided: () => void }) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState("");
  const { data } = useApi<CourseView>(open ? `/admin/courses/${course.id}` : null);
  const pending = course.status === "in_review";

  async function decide(decision: "approved" | "rejected") {
    setBusy(decision);
    try {
      await api(`/admin/courses/${course.id}/decision`, { method: "POST", json: { decision, note } });
      toast(decision === "approved" ? `"${course.title}" is published.` : "Sent back to the instructor.");
      onDecided();
    } catch (failure) {
      toast(errorMessage(failure), "error");
    } finally {
      setBusy("");
    }
  }

  return (
    <article className="card stack">
      <div className="stack-sm" style={{ gap: 2 }}>
        <h2 style={{ margin: 0 }}>{course.title}</h2>
        <span className="small muted">{course.instructorName} · {categoryLabel(course.category)} · {course.lessonCount} lessons · updated {dateTime(course.updatedAt)}</span>
      </div>
      <p style={{ margin: 0 }}>{course.summary}</p>
      {course.reviewNote && <p className="small muted" style={{ margin: 0 }}>Note: {course.reviewNote}</p>}
      <div><Button size="sm" variant="ghost" onClick={() => setOpen(!open)}>{open ? "Hide lessons" : "Read the lessons"}</Button></div>
      {open && data && (
        <div className="stack">
          {data.lessons.map((lesson, index) => (
            <div key={lesson.id} className="lesson-edit stack-sm">
              <span className="caption">LESSON {index + 1}</span>
              <span className="strong">{lesson.title}</span>
              <p className="small" style={{ margin: 0, whiteSpace: "pre-line" }}>{lesson.body}</p>
              {lesson.mediaUrl && <a className="small" href={lesson.mediaUrl} target="_blank" rel="noopener noreferrer nofollow">{lesson.mediaUrl} <ExternalIcon width={12} /></a>}
            </div>
          ))}
          <div className="lesson-edit stack-sm">
            <span className="caption">PRACTICAL TASK</span>
            <span className="strong">{course.task.title}</span>
            <p className="small" style={{ margin: 0 }}>{course.task.brief}</p>
            <ul className="rubric">{course.task.rubric.map((point) => <li key={point}>{point}</li>)}</ul>
          </div>
        </div>
      )}
      {pending && (
        <>
          <Field label="Note to the instructor" hint="Required when you send it back.">
            <textarea className="textarea" value={note} maxLength={600} onChange={(e) => setNote(e.target.value)} />
          </Field>
          <div className="row" style={{ gap: 8 }}>
            <Button variant="primary" loading={busy === "approved"} onClick={() => decide("approved")}>Approve and publish</Button>
            <Button loading={busy === "rejected"} disabled={!note.trim()} onClick={() => decide("rejected")}>Send back</Button>
          </div>
        </>
      )}
    </article>
  );
}

/** Let an experienced creator teach before they have a completed Rebook job. */
function GrantInstructor() {
  const toast = useToast();
  const [handle, setHandle] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  async function grant() {
    setBusy(true);
    setProblem("");
    try {
      await api("/admin/instructors", { method: "POST", json: { handle: handle.trim() } });
      toast(`${handle.trim()} can now teach.`);
      setHandle("");
    } catch (failure) {
      setProblem(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="card stack" style={{ marginTop: 24 }} aria-labelledby="grant-heading">
      <h2 id="grant-heading" style={{ margin: 0 }}>Let someone teach</h2>
      <p className="small muted" style={{ margin: 0 }}>Creators can teach once they're ID verified and have a completed job. Grant it early for an experienced creator you've checked.</p>
      {problem && <Notice tone="error">{problem}</Notice>}
      <div className="row" style={{ alignItems: "flex-end", gap: 8 }}>
        <Field label="Creator Hub handle"><input className="input" value={handle} onChange={(e) => setHandle(e.target.value)} placeholder="thando-visuals" autoCapitalize="off" /></Field>
        <Button loading={busy} disabled={!handle.trim()} onClick={grant}>Grant</Button>
      </div>
    </section>
  );
}
