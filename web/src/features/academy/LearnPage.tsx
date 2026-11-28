import { useRef, useState, type FormEvent } from "react";
import { Link, useParams } from "react-router";
import { api, errorMessage, uploadFile } from "../../lib/api.ts";
import { date } from "../../lib/format.ts";
import type { AcademyMe, CourseProgress, CourseView } from "../../lib/types.ts";
import { useApi } from "../../lib/useApi.ts";
import { BookIcon, CheckIcon, ExternalIcon, GradCapIcon, UploadIcon } from "../../components/icons.tsx";
import {
  Button, EmptyState, ErrorState, Field, Notice, PageHead, PageLoader, StatusChip, useToast,
} from "../../components/ui.tsx";
import { CourseCard } from "./CatalogPage.tsx";

/** The learner's dashboard: courses in progress and badges earned. */
export function AcademyHome() {
  const { data, error, loading, reload } = useApi<AcademyMe>("/academy/me");
  if (loading && !data) return <PageLoader />;
  if (error && !data) return <ErrorState error={error} retry={reload} />;
  if (!data) return null;
  return (
    <>
      <PageHead title="Academy" sub="Free courses from working creators. Pass the practical task to earn a badge on your Creator Hub."
        actions={<Link className="btn btn-primary btn-sm" to="/academy">Browse courses</Link>} />
      <div className="stack-lg">
        {data.badges.length > 0 && (
          <section className="card stack-sm" aria-labelledby="badges-heading">
            <h2 id="badges-heading" style={{ margin: 0 }}>Your badges</h2>
            <ul className="badge-list">
              {data.badges.map((badge) => (
                <li key={badge.courseId} className="academy-badge">
                  <GradCapIcon width={18} height={18} />
                  <span><span className="strong">{badge.title}</span><br /><span className="small muted">Passed {date(badge.earnedAt)} · taught by {badge.instructorName}</span></span>
                </li>
              ))}
            </ul>
            <p className="small muted" style={{ margin: 0 }}>Badges show on your public Creator Hub and help businesses find you. <Link to="/app/hub">Set up your Hub</Link></p>
          </section>
        )}
        {data.courses.length === 0 ? (
          <div className="card">
            <EmptyState icon={<GradCapIcon />} title="You haven't started a course yet"
              action={<Link className="btn btn-primary" to="/academy">Browse free courses</Link>}>
              Pick a course in your field. Each one ends with a practical task you can add to your portfolio.
            </EmptyState>
          </div>
        ) : (
          <section className="stack" aria-labelledby="learning-heading">
            <h2 id="learning-heading" style={{ margin: 0 }}>Your courses</h2>
            <div className="grid-cards">
              {data.courses.map((course) => (
                <div key={course.id} className="stack-sm">
                  <CourseCard course={course} to={`/app/academy/${course.id}`} />
                  <ProgressBar progress={course.progress} />
                </div>
              ))}
            </div>
          </section>
        )}
        {data.canTeach && (
          <Notice tone="info">You can teach on Rebook Academy. <Link to="/app/teach">Create a free course</Link> and help the next creator get started.</Notice>
        )}
      </div>
    </>
  );
}

function ProgressBar({ progress }: { progress: CourseProgress }) {
  const status = progress.submission?.status;
  const label = status === "passed" ? "Passed" : status === "submitted" ? "Task submitted" : status === "needs_work" ? "Task needs work"
    : `${progress.completed} of ${progress.total} lessons`;
  return (
    <div className="progress" aria-label={label}>
      <span className="progress-track"><span style={{ width: `${progress.total ? (progress.completed / progress.total) * 100 : 0}%` }} /></span>
      <span className="small muted">{label}</span>
    </div>
  );
}

/** Learning a course: one lesson at a time, then the practical task. */
export function LearnPage() {
  const { id = "" } = useParams();
  const toast = useToast();
  const { data, error, loading, reload, setData } = useApi<CourseView>(`/academy/courses/${id}`);
  const [index, setIndex] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  if (loading && !data) return <PageLoader />;
  if (error && !data) return <ErrorState error={error} retry={reload} />;
  if (!data) return null;
  const { course, lessons, progress } = data;
  if (!data.enrolled || !progress) {
    return (
      <>
        <PageHead back={{ to: "/app/academy", label: "Academy" }} title={course.title} sub={`Taught by ${course.instructorName}`} />
        <div className="card stack">
          <p style={{ margin: 0 }}>{course.summary}</p>
          <div><Button variant="primary" loading={busy} onClick={async () => {
            setBusy(true);
            try {
              setData(await api<CourseView>(`/academy/courses/${id}/enrol`, { method: "POST" }));
            } catch (failure) {
              toast(errorMessage(failure), "error");
            } finally {
              setBusy(false);
            }
          }}>Start free</Button></div>
        </div>
      </>
    );
  }
  const done = new Set(progress.completedLessonIds);
  const firstOpen = lessons.findIndex((lesson) => !done.has(lesson.id));
  const current = index ?? (firstOpen === -1 ? lessons.length : firstOpen);
  const lesson = lessons[current];
  const allDone = progress.completed >= progress.total;

  async function complete() {
    if (!lesson) return;
    setBusy(true);
    try {
      const next = await api<CourseProgress>(`/academy/courses/${id}/lessons/${lesson.id}/complete`, { method: "POST" });
      setData({ ...data!, progress: next });
      setIndex(current + 1);
      window.scrollTo(0, 0);
    } catch (failure) {
      toast(errorMessage(failure), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHead back={{ to: "/app/academy", label: "Academy" }} title={course.title} sub={`Taught by ${course.instructorName}`} />
      <div className="learn">
        <nav className="card lesson-nav" aria-label="Lessons">
          <ProgressBar progress={progress} />
          <ol className="lesson-outline">
            {lessons.map((entry, position) => (
              <li key={entry.id}>
                <button type="button" className={position === current ? "on" : ""} aria-current={position === current ? "step" : undefined} onClick={() => setIndex(position)}>
                  {done.has(entry.id) ? <CheckIcon width={16} /> : <BookIcon width={16} />}<span>{entry.title}</span>
                </button>
              </li>
            ))}
            <li>
              <button type="button" className={current >= lessons.length ? "on" : ""} onClick={() => setIndex(lessons.length)}>
                <GradCapIcon width={16} /><span>Practical task</span>
              </button>
            </li>
          </ol>
        </nav>

        {lesson ? (
          <article className="card stack lesson" aria-labelledby="lesson-title">
            <span className="caption">LESSON {current + 1} OF {lessons.length}</span>
            <h2 id="lesson-title" style={{ margin: 0 }}>{lesson.title}</h2>
            {lesson.body.split(/\n{2,}/).map((paragraph, i) => <p key={i} className="lesson-body">{paragraph}</p>)}
            {lesson.mediaUrl && (
              <a className="btn btn-secondary btn-sm" style={{ alignSelf: "flex-start" }} href={lesson.mediaUrl} target="_blank" rel="noopener noreferrer nofollow">
                Watch the video<ExternalIcon />
              </a>
            )}
            <div className="row" style={{ gap: 8 }}>
              {done.has(lesson.id)
                ? <Button variant="primary" onClick={() => setIndex(current + 1)}>Next</Button>
                : <Button variant="primary" loading={busy} onClick={complete}>Mark complete and continue</Button>}
            </div>
          </article>
        ) : (
          <TaskPanel view={data} allDone={allDone} onSubmitted={reload} />
        )}
      </div>
    </>
  );
}

function TaskPanel({ view, allDone, onSubmitted }: { view: CourseView; allDone: boolean; onSubmitted: () => void }) {
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const { course, progress } = view;
  const submission = progress?.submission;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!file) return setProblem("Choose the file to submit.");
    if (file.size > 5 * 1024 * 1024) return setProblem("Files must be 5 MB or smaller. Zip several files together if needed.");
    setBusy(true);
    setProblem("");
    try {
      const params = new URLSearchParams({ filename: file.name, ...(note.trim() ? { note: note.trim() } : {}) });
      await uploadFile(`/academy/courses/${course.id}/submission?${params}`, file);
      toast(`Submitted. ${course.instructorName} will give you feedback.`);
      if (input.current) input.current.value = "";
      setFile(null);
      setNote("");
      onSubmitted();
    } catch (failure) {
      setProblem(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  const statusLine = submission && {
    submitted: <StatusChip status="requested" label="Waiting for feedback" />,
    passed: <StatusChip status="approved" label="Passed" />,
    needs_work: <StatusChip status="changes_requested" label="Needs work" />,
  }[submission.status];

  return (
    <section className="card stack" aria-labelledby="task-title">
      <span className="caption">PRACTICAL TASK</span>
      <div className="row-between"><h2 id="task-title" style={{ margin: 0 }}>{course.task.title}</h2>{statusLine}</div>
      <p style={{ margin: 0, maxWidth: "62ch" }}>{course.task.brief}</p>
      <ul className="rubric">{course.task.rubric.map((point) => <li key={point}>{point}</li>)}</ul>
      {submission?.feedback && (
        <blockquote className="review-reply" style={{ margin: 0 }}>
          <span className="strong">{course.instructorName}:</span> {submission.feedback}
        </blockquote>
      )}
      {submission?.status === "passed" ? (
        <Notice tone="success">You passed! The badge is on your Creator Hub. <Link to="/app/hub">See your Hub</Link></Notice>
      ) : submission?.status === "submitted" ? (
        <p className="muted" style={{ margin: 0 }}>Your work is with {course.instructorName}. You'll see their feedback here.</p>
      ) : !allDone ? (
        <Notice tone="info">Finish every lesson first, then submit your task here.</Notice>
      ) : !view.canSubmit ? (
        <Notice tone="warning">Practical tasks are saved to your Vault, which comes with a creator or learner account. <Link to="/signup?type=learner">Create a learner account</Link></Notice>
      ) : (
        <form className="stack" onSubmit={submit}>
          {problem && <Notice tone="error">{problem}</Notice>}
          <Field label="Your work" hint="Up to 5 MB. It's saved to your Vault with a fingerprint.">
            <input ref={input} className="input" type="file" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </Field>
          <Field label={`A note for ${course.instructorName?.split(" ")[0] ?? "your instructor"}`} optional>
            <input className="input" value={note} maxLength={600} onChange={(e) => setNote(e.target.value)} placeholder="What you tried and what you'd like feedback on." />
          </Field>
          <div><Button type="submit" variant="primary" loading={busy}><UploadIcon />{submission ? "Resubmit" : "Submit task"}</Button></div>
        </form>
      )}
    </section>
  );
}
