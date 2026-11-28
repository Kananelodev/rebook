import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { api, errorMessage } from "../../lib/api.ts";
import { useAuth } from "../../lib/auth.tsx";
import { categories, categoryLabel } from "../../lib/catalog.ts";
import type { Course, CourseView } from "../../lib/types.ts";
import { useApi } from "../../lib/useApi.ts";
import { BookIcon, CheckIcon, GradCapIcon } from "../../components/icons.tsx";
import { Button, EmptyState, ErrorState, Notice, PageLoader, Spinner, useToast } from "../../components/ui.tsx";
import { Sparkle } from "../../components/brand.tsx";

export const levelLabel: Record<string, string> = { beginner: "Beginner", intermediate: "Intermediate" };

/** Public catalogue: free courses taught by verified, working creators. */
export function CatalogPage() {
  const [category, setCategory] = useState("");
  const { data, error, loading, reload } = useApi<Course[]>(`/academy/courses${category ? `?category=${category}` : ""}`);
  return (
    <div className="container stack-lg" style={{ padding: "40px 16px 0" }}>
      <div className="stack-sm">
        <h1>Rebook Academy</h1>
        <p className="muted" style={{ maxWidth: "60ch" }}>
          Free, practical courses taught by verified creators who work on Rebook. Finish the lessons, do the practical task,
          and get feedback from the instructor. Pass, and the badge goes on your Creator Hub where businesses can see it.
        </p>
      </div>
      <div className="pill-scroll" role="group" aria-label="Category">
        <button type="button" className={`pill${category ? "" : " on"}`} aria-pressed={!category} onClick={() => setCategory("")}>All</button>
        {categories.map((entry) => (
          <button key={entry.id} type="button" className={`pill${category === entry.id ? " on" : ""}`} aria-pressed={category === entry.id}
            onClick={() => setCategory(category === entry.id ? "" : entry.id)}>{entry.label}</button>
        ))}
      </div>
      {error && <ErrorState error={error} retry={reload} />}
      {loading && !data && <Spinner />}
      {data && data.length === 0 && (
        <div className="card"><EmptyState icon={<GradCapIcon />} title="No courses in this category yet">New courses appear as verified creators publish them.</EmptyState></div>
      )}
      {data && data.length > 0 && (
        <div className="grid-cards">{data.map((course) => <CourseCard key={course.id} course={course} />)}</div>
      )}
    </div>
  );
}

export function CourseCard({ course, to }: { course: Course; to?: string }) {
  return (
    <Link to={to ?? `/academy/${course.id}`} className="card course-card">
      <span className="course-tag">{categoryLabel(course.category)} · {levelLabel[course.level]}</span>
      <span className="course-title">{course.title}</span>
      <span className="small muted">{course.summary}</span>
      <span className="facts" style={{ marginTop: "auto" }}>
        <span>By {course.instructorName}</span>
        <span>{course.lessonCount} lessons</span>
        {Boolean(course.graduateCount) && <span>{course.graduateCount} passed</span>}
        <span className="strong" style={{ color: "var(--wine)" }}>Free</span>
      </span>
      {course.sample && <span className="meta" style={{ color: "var(--wine)" }}>Sample course</span>}
    </Link>
  );
}

/** Public course page: outline, practical task and rubric; enrol to start. */
export function CoursePage() {
  const { id = "" } = useParams();
  const { me } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const { data, error, loading, reload } = useApi<CourseView>(`/academy/courses/${id}`);
  if (loading && !data) return <PageLoader />;
  if (error || !data) return <div className="container" style={{ padding: "48px 16px" }}>{error && <ErrorState error={error} retry={reload} />}</div>;
  const { course, lessons } = data;

  async function enrol() {
    if (!me) return navigate(`/signup?type=learner&next=${encodeURIComponent(`/app/academy/${id}`)}`);
    setBusy(true);
    try {
      if (!data!.enrolled) await api(`/academy/courses/${id}/enrol`, { method: "POST" });
      navigate(`/app/academy/${id}`);
    } catch (failure) {
      toast(errorMessage(failure), "error");
      setBusy(false);
    }
  }

  return (
    <div className="container stack-lg" style={{ padding: "24px 16px 0", maxWidth: 760 }}>
      <Link className="back" to="/academy" style={{ margin: 0 }}>← All courses</Link>
      <section className="stack-sm">
        <span className="course-tag">{categoryLabel(course.category)} · {levelLabel[course.level]} · Free</span>
        <h1 style={{ fontSize: "var(--fs-headline)" }}>{course.title}</h1>
        <p className="serif-lg" style={{ color: "var(--wine)", margin: 0 }}>
          taught by {course.instructorHandle ? <Link to={`/c/${course.instructorHandle}`} style={{ color: "inherit" }}>{course.instructorName}</Link> : course.instructorName}
        </p>
        {course.sample && <p className="meta" style={{ color: "var(--wine)" }}>Sample course · fictional instructor</p>}
        <p style={{ maxWidth: "62ch" }}>{course.summary}</p>
        <div className="row" style={{ gap: 12 }}>
          {data.isInstructor ? (
            <Link className="btn btn-secondary" to={`/app/teach/${course.id}`}>Manage your course</Link>
          ) : (
            <Button variant="primary" loading={busy} onClick={enrol}>{data.enrolled ? "Continue learning" : "Start free"} <Sparkle size={16} /></Button>
          )}
          <span className="small muted">{course.learnerCount ?? 0} learning · {course.graduateCount ?? 0} passed</span>
        </div>
      </section>

      <section className="card stack" aria-labelledby="outline-heading">
        <h2 id="outline-heading" style={{ margin: 0 }}>What you'll learn</h2>
        <ol className="lesson-outline">
          {lessons.map((lesson) => (
            <li key={lesson.id}>
              {data.progress?.completedLessonIds.includes(lesson.id) ? <CheckIcon width={16} /> : <BookIcon width={16} />}
              <span>{lesson.title}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="card stack" aria-labelledby="task-heading">
        <h2 id="task-heading" style={{ margin: 0 }}>The practical task</h2>
        <p className="strong" style={{ margin: 0 }}>{course.task.title}</p>
        <p style={{ margin: 0, maxWidth: "62ch" }}>{course.task.brief}</p>
        <div className="stack-sm">
          <span className="caption">HOW {course.instructorName?.split(" ")[0]?.toUpperCase()} WILL MARK IT</span>
          <ul className="rubric">{course.task.rubric.map((point) => <li key={point}>{point}</li>)}</ul>
        </div>
        <Notice tone="info">Your task is saved to your Vault with a fingerprint, so the work stays provably yours.</Notice>
      </section>
    </div>
  );
}
