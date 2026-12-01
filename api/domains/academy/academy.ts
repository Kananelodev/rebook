/**
 * The Academy: verified, experienced creators teach free courses; aspiring
 * creators learn, submit a practical task, and earn a badge that shows on their
 * Creator Hub and counts in search and matching.
 *
 * Course:     draft → in_review → published | rejected   (withdraw → draft to edit)
 * Submission: submitted → passed | needs_work             (resubmit → submitted)
 *
 * Who teaches: ID-verified creators with at least one completed job, or anyone
 * a Rebook admin grants. Every course is reviewed by an admin before it goes
 * public, and the instructor declares they own or may use the material.
 */
import { randomUUID } from "node:crypto";
import { transaction, type Db } from "../../adapters/db.ts";
import type { Actor } from "../accounts/accounts.ts";
import { isCategory } from "../marketplace/catalog.ts";
import type { Vault } from "../vault/vault.ts";

type ErrorCode = "VALIDATION" | "FORBIDDEN" | "NOT_FOUND" | "CONFLICT" | "INVALID_TRANSITION";

export class AcademyError extends Error {
  readonly code: ErrorCode;

  constructor(code: ErrorCode, message: string) {
    super(message);
    this.name = "AcademyError";
    this.code = code;
  }
}

export interface AcademyTrust {
  isIdVerified(userId: string): boolean;
}

export const levels = ["beginner", "intermediate"] as const;
const maxLessons = 12;

function text(value: unknown, field: string, max: number, required = true): string {
  const trimmed = typeof value === "string" ? value.trim() : "";
  if (required && !trimmed) throw new AcademyError("VALIDATION", `Enter ${field}.`);
  if (trimmed.length > max || /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/u.test(trimmed)) {
    throw new AcademyError("VALIDATION", `Keep ${field} under ${max} characters.`);
  }
  return trimmed;
}

function mediaLink(value: unknown): string {
  const link = typeof value === "string" ? value.trim() : "";
  if (!link) return "";
  try {
    const url = new URL(link);
    if (url.protocol === "https:" && link.length <= 500) return url.toString();
  } catch {
    // fall through
  }
  throw new AcademyError("VALIDATION", "Media links must be https:// addresses, for example a YouTube video.");
}

const isAdmin = (actor: Actor) => actor.roles.includes("admin");

const toCourse = (row: Record<string, unknown>) => ({
  id: String(row.id),
  instructorId: String(row.instructor_id),
  instructorName: row.instructor_name ? String(row.instructor_name) : undefined,
  instructorHandle: row.instructor_handle ? String(row.instructor_handle) : null,
  title: String(row.title),
  category: String(row.category),
  level: String(row.level) as (typeof levels)[number],
  summary: String(row.summary),
  task: { title: String(row.task_title), brief: String(row.task_brief), rubric: JSON.parse(String(row.rubric)) as string[] },
  status: String(row.status) as "draft" | "in_review" | "published" | "rejected",
  reviewNote: row.review_note ? String(row.review_note) : undefined,
  sample: row.sample === 1,
  lessonCount: row.lesson_count === undefined ? undefined : Number(row.lesson_count),
  learnerCount: row.learner_count === undefined ? undefined : Number(row.learner_count),
  graduateCount: row.graduate_count === undefined ? undefined : Number(row.graduate_count),
  updatedAt: String(row.updated_at),
  publishedAt: row.published_at ? String(row.published_at) : undefined,
});

const toLesson = (row: Record<string, unknown>) => ({
  id: String(row.id), position: Number(row.position), title: String(row.title), body: String(row.body), mediaUrl: String(row.media_url),
});

const toSubmission = (row: Record<string, unknown>) => ({
  id: String(row.id),
  courseId: String(row.course_id),
  learnerId: String(row.learner_id),
  learnerName: row.learner_name ? String(row.learner_name) : undefined,
  vaultAssetId: String(row.vault_asset_id),
  note: String(row.note),
  status: String(row.status) as "submitted" | "passed" | "needs_work",
  feedback: String(row.feedback),
  reviewedAt: row.reviewed_at ? String(row.reviewed_at) : undefined,
  updatedAt: String(row.updated_at),
});

export type Course = ReturnType<typeof toCourse>;
export type Lesson = ReturnType<typeof toLesson>;
export type Submission = ReturnType<typeof toSubmission>;

export function createAcademy(db: Db, vault: Vault, trust: AcademyTrust, { hideSamples = false } = {}) {
  // Outside demo mode, work posted by the fictional seeded people stays in the database but is never shown publicly.
  const isSampleUser = (userId: string) =>
    hideSamples && Boolean(db.prepare("SELECT 1 FROM users WHERE id = ? AND is_demo = 1").get(userId));
  const courseSelect = `SELECT c.*, u.display_name AS instructor_name, p.handle AS instructor_handle,
      (SELECT COUNT(*) FROM lessons l WHERE l.course_id = c.id) AS lesson_count,
      (SELECT COUNT(*) FROM enrolments e WHERE e.course_id = c.id) AS learner_count,
      (SELECT COUNT(*) FROM submissions s WHERE s.course_id = c.id AND s.status = 'passed') AS graduate_count
    FROM courses c JOIN users u ON u.id = c.instructor_id
    LEFT JOIN creator_profiles p ON p.user_id = c.instructor_id AND p.published = 1`;

  function load(id: string): Course {
    const row = db.prepare(`${courseSelect} WHERE c.id = ?`).get(id);
    if (!row) throw new AcademyError("NOT_FOUND", "That course does not exist.");
    return toCourse(row);
  }

  const lessonsOf = (courseId: string) =>
    db.prepare("SELECT * FROM lessons WHERE course_id = ? ORDER BY position").all(courseId).map(toLesson);

  function own(actor: Actor, id: string): Course {
    const course = load(id);
    if (course.instructorId !== actor.userId) throw new AcademyError("NOT_FOUND", "That course does not exist.");
    return course;
  }

  /** Published courses are public; drafts are visible to their instructor and admins only. */
  function visible(actor: Actor | undefined, id: string): Course {
    const course = load(id);
    const owner = Boolean(actor && (actor.userId === course.instructorId || isAdmin(actor)));
    // A sample course stays readable only for learners who already enrolled in it.
    const shown = !isSampleUser(course.instructorId) || Boolean(actor && isEnrolled(actor.userId, id));
    const allowed = owner || (course.status === "published" && shown);
    if (!allowed) throw new AcademyError("NOT_FOUND", "That course does not exist.");
    return course;
  }

  const isEnrolled = (userId: string, courseId: string) =>
    Boolean(db.prepare("SELECT 1 FROM enrolments WHERE course_id = ? AND learner_id = ?").get(courseId, userId));

  function submissionRow(courseId: string, learnerId: string) {
    const row = db.prepare("SELECT * FROM submissions WHERE course_id = ? AND learner_id = ?").get(courseId, learnerId);
    return row ? toSubmission(row) : null;
  }

  function progress(userId: string, courseId: string) {
    const done = db.prepare(`SELECT p.lesson_id FROM lesson_progress p JOIN lessons l ON l.id = p.lesson_id
      WHERE l.course_id = ? AND p.learner_id = ?`).all(courseId, userId).map((row) => String(row.lesson_id));
    const total = Number(db.prepare("SELECT COUNT(*) AS n FROM lessons WHERE course_id = ?").get(courseId)!.n);
    return { completedLessonIds: done, completed: done.length, total, submission: submissionRow(courseId, userId) };
  }

  function canTeach(actor: Actor): boolean {
    if (db.prepare("SELECT 1 FROM instructor_grants WHERE user_id = ?").get(actor.userId)) return true;
    if (!actor.roles.includes("creator") || !trust.isIdVerified(actor.userId)) return false;
    return Boolean(db.prepare("SELECT 1 FROM bookings WHERE creator_id = ? AND status = 'approved' LIMIT 1").get(actor.userId));
  }

  function courseInput(input: Record<string, unknown>) {
    if (!isCategory(input.category)) throw new AcademyError("VALIDATION", "Choose a category.");
    const level = levels.includes(input.level as (typeof levels)[number]) ? input.level as string : "beginner";
    const rubric = Array.isArray(input.rubric) ? input.rubric.map((item) => text(item, "each rubric point", 200, false)).filter(Boolean) : [];
    if (rubric.length > 8) throw new AcademyError("VALIDATION", "Keep the rubric to 8 points or fewer.");
    const lessons = Array.isArray(input.lessons) ? input.lessons : [];
    if (lessons.length > maxLessons) throw new AcademyError("VALIDATION", `Keep a course to ${maxLessons} lessons or fewer.`);
    return {
      title: text(input.title, "a course title", 100),
      category: input.category as string,
      level,
      summary: text(input.summary, "a short summary", 600, false),
      taskTitle: text(input.taskTitle, "the practical task title", 120, false),
      taskBrief: text(input.taskBrief, "the practical task", 1500, false),
      rubric,
      lessons: lessons.map((lesson, index) => {
        const value = (lesson ?? {}) as Record<string, unknown>;
        return {
          id: typeof value.id === "string" && value.id ? value.id : randomUUID(),
          title: text(value.title, `a title for lesson ${index + 1}`, 120),
          body: text(value.body, `the text of lesson ${index + 1}`, 8000),
          mediaUrl: mediaLink(value.mediaUrl),
        };
      }),
    };
  }

  function saveLessons(courseId: string, lessons: ReturnType<typeof courseInput>["lessons"]) {
    // Keep ids that still belong to this course so learners' progress survives edits.
    const existing = new Set(lessonsOf(courseId).map((lesson) => lesson.id));
    const kept = new Set<string>();
    lessons.forEach((lesson, index) => {
      if (existing.has(lesson.id)) {
        db.prepare("UPDATE lessons SET position = ?, title = ?, body = ?, media_url = ? WHERE id = ?")
          .run(index, lesson.title, lesson.body, lesson.mediaUrl, lesson.id);
        kept.add(lesson.id);
      } else {
        const id = randomUUID();
        db.prepare("INSERT INTO lessons (id, course_id, position, title, body, media_url) VALUES (?, ?, ?, ?, ?, ?)")
          .run(id, courseId, index, lesson.title, lesson.body, lesson.mediaUrl);
      }
    });
    for (const id of existing) if (!kept.has(id)) db.prepare("DELETE FROM lessons WHERE id = ?").run(id);
  }

  /** Passed courses for a learner: their Academy badges. */
  function badges(userId: string) {
    return db.prepare(`SELECT c.id, c.title, c.category, u.display_name AS instructor_name, s.reviewed_at
      FROM submissions s JOIN courses c ON c.id = s.course_id JOIN users u ON u.id = c.instructor_id
      WHERE s.learner_id = ? AND s.status = 'passed' AND c.status = 'published' ORDER BY s.reviewed_at DESC`).all(userId)
      .map((row) => ({
        courseId: String(row.id), title: String(row.title), category: String(row.category),
        instructorName: String(row.instructor_name), earnedAt: String(row.reviewed_at),
      }));
  }

  return {
    canTeach,
    badges,

    // ---- Public catalogue -------------------------------------------------

    catalogue(filters: { category?: unknown } = {}): Course[] {
      const params: string[] = [];
      let where = "c.status = 'published'" + (hideSamples ? " AND u.is_demo = 0" : "");
      if (isCategory(filters.category)) { where += " AND c.category = ?"; params.push(filters.category); }
      return db.prepare(`${courseSelect} WHERE ${where} ORDER BY c.published_at DESC LIMIT 100`).all(...params).map(toCourse);
    },

    /** A course page. Lesson text is for enrolled learners, the instructor and admins; everyone sees the outline. */
    view(actor: Actor | undefined, id: string) {
      const course = visible(actor, id);
      const enrolled = Boolean(actor && isEnrolled(actor.userId, id));
      const full = enrolled || Boolean(actor && (actor.userId === course.instructorId || isAdmin(actor)));
      const lessons = lessonsOf(id).map((lesson) => full ? lesson : { ...lesson, body: "", mediaUrl: "" });
      return {
        course, lessons, enrolled,
        isInstructor: Boolean(actor && actor.userId === course.instructorId),
        progress: enrolled && actor ? progress(actor.userId, id) : null,
        canSubmit: Boolean(actor?.roles.includes("creator")),
      };
    },

    // ---- Learners -----------------------------------------------------------

    enrol(actor: Actor, id: string, now = new Date()) {
      const course = load(id);
      if (course.status !== "published" || isSampleUser(course.instructorId)) throw new AcademyError("NOT_FOUND", "That course does not exist.");
      if (course.instructorId === actor.userId) throw new AcademyError("VALIDATION", "You can't enrol in your own course.");
      db.prepare("INSERT OR IGNORE INTO enrolments (course_id, learner_id, created_at) VALUES (?, ?, ?)").run(id, actor.userId, now.toISOString());
      return this.view(actor, id);
    },

    completeLesson(actor: Actor, courseId: string, lessonId: string, now = new Date()) {
      if (!isEnrolled(actor.userId, courseId)) throw new AcademyError("FORBIDDEN", "Enrol in the course first.");
      const lesson = db.prepare("SELECT 1 FROM lessons WHERE id = ? AND course_id = ?").get(lessonId, courseId);
      if (!lesson) throw new AcademyError("NOT_FOUND", "That lesson does not exist.");
      db.prepare("INSERT OR IGNORE INTO lesson_progress (lesson_id, learner_id, completed_at) VALUES (?, ?, ?)")
        .run(lessonId, actor.userId, now.toISOString());
      return progress(actor.userId, courseId);
    },

    /**
     * Submit the practical task. The file goes into the learner's Vault with its
     * fingerprint (so they keep proof of their own work), then to the instructor.
     */
    submitTask(actor: Actor, courseId: string, filename: string, content: Buffer, note: unknown, now = new Date()): Submission {
      const course = load(courseId);
      if (course.status !== "published") throw new AcademyError("NOT_FOUND", "That course does not exist.");
      if (!isEnrolled(actor.userId, courseId)) throw new AcademyError("FORBIDDEN", "Enrol in the course first.");
      if (!actor.roles.includes("creator")) {
        throw new AcademyError("FORBIDDEN", "Practical tasks are saved to your Vault, which comes with a creator or learner account.");
      }
      const state = progress(actor.userId, courseId);
      if (state.completed < state.total) throw new AcademyError("INVALID_TRANSITION", "Finish every lesson before you submit the practical task.");
      if (state.submission?.status === "passed") throw new AcademyError("CONFLICT", "You've already passed this course.");
      if (state.submission?.status === "submitted") throw new AcademyError("CONFLICT", "Your task is waiting for feedback. You can resubmit if it needs work.");
      const cleanNote = text(note, "your note", 600, false);
      const asset = vault.save(actor, filename, content, { project: `Academy: ${course.title}`.slice(0, 120) });
      const at = now.toISOString();
      if (state.submission) {
        db.prepare(`UPDATE submissions SET vault_asset_id = ?, note = ?, status = 'submitted', updated_at = ? WHERE id = ?`)
          .run(asset.id, cleanNote, at, state.submission.id);
        return submissionRow(courseId, actor.userId)!;
      }
      db.prepare(`INSERT INTO submissions (id, course_id, learner_id, vault_asset_id, note, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?)`).run(randomUUID(), courseId, actor.userId, asset.id, cleanNote, at, at);
      return submissionRow(courseId, actor.userId)!;
    },

    /** The learner's dashboard: enrolled courses with progress, and badges earned. */
    mine(actor: Actor) {
      const courses = db.prepare(`${courseSelect} JOIN enrolments e ON e.course_id = c.id AND e.learner_id = ?
        WHERE c.status = 'published' ORDER BY e.created_at DESC`).all(actor.userId).map(toCourse);
      return {
        courses: courses.map((course) => ({ ...course, progress: progress(actor.userId, course.id) })),
        badges: badges(actor.userId),
        canTeach: canTeach(actor),
      };
    },

    // ---- Instructors --------------------------------------------------------

    teaching(actor: Actor) {
      const courses = db.prepare(`${courseSelect} WHERE c.instructor_id = ? ORDER BY c.updated_at DESC`).all(actor.userId).map(toCourse);
      return {
        canTeach: canTeach(actor),
        courses: courses.map((course) => ({
          ...course,
          awaitingFeedback: Number(db.prepare("SELECT COUNT(*) AS n FROM submissions WHERE course_id = ? AND status = 'submitted'").get(course.id)!.n),
        })),
      };
    },

    createCourse(actor: Actor, input: Record<string, unknown>, now = new Date()): Course {
      if (!canTeach(actor)) {
        throw new AcademyError("FORBIDDEN", "Teaching opens once your ID is verified and you've completed a job on Rebook.");
      }
      const values = courseInput(input);
      const id = randomUUID();
      const at = now.toISOString();
      transaction(db, () => {
        db.prepare(`INSERT INTO courses (id, instructor_id, title, category, level, summary, task_title, task_brief, rubric,
          created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
          .run(id, actor.userId, values.title, values.category, values.level, values.summary, values.taskTitle,
            values.taskBrief, JSON.stringify(values.rubric), at, at);
        saveLessons(id, values.lessons);
      });
      return load(id);
    },

    /** Edit a draft or rejected course (withdraw a published one first). */
    updateCourse(actor: Actor, id: string, input: Record<string, unknown>, now = new Date()): Course {
      const course = own(actor, id);
      if (course.status === "in_review" || course.status === "published") {
        throw new AcademyError("INVALID_TRANSITION", "Move the course back to draft before editing it.");
      }
      const values = courseInput(input);
      transaction(db, () => {
        db.prepare(`UPDATE courses SET title = ?, category = ?, level = ?, summary = ?, task_title = ?, task_brief = ?, rubric = ?,
          updated_at = ? WHERE id = ?`).run(values.title, values.category, values.level, values.summary, values.taskTitle,
          values.taskBrief, JSON.stringify(values.rubric), now.toISOString(), id);
        saveLessons(id, values.lessons);
      });
      return load(id);
    },

    /** The instructor's own view: everything, plus submissions to give feedback on. */
    teachView(actor: Actor, id: string) {
      const course = own(actor, id);
      const submissions = db.prepare(`SELECT s.*, u.display_name AS learner_name FROM submissions s JOIN users u ON u.id = s.learner_id
        WHERE s.course_id = ? ORDER BY (s.status = 'submitted') DESC, s.updated_at DESC`).all(id).map(toSubmission);
      return { course, lessons: lessonsOf(id), submissions };
    },

    submitForReview(actor: Actor, id: string, rightsDeclared: unknown, now = new Date()): Course {
      const course = own(actor, id);
      if (course.status !== "draft" && course.status !== "rejected") throw new AcademyError("INVALID_TRANSITION", "This course is already in review or published.");
      if (!canTeach(actor)) throw new AcademyError("FORBIDDEN", "Teaching opens once your ID is verified and you've completed a job on Rebook.");
      if (rightsDeclared !== true) throw new AcademyError("VALIDATION", "Confirm that you own or have permission to use everything in this course.");
      if (!course.lessonCount) throw new AcademyError("VALIDATION", "Add at least one lesson.");
      if (!course.summary) throw new AcademyError("VALIDATION", "Add a short summary so learners know what they'll get.");
      if (!course.task.title || !course.task.brief || course.task.rubric.length === 0) {
        throw new AcademyError("VALIDATION", "Add the practical task and at least one rubric point; it's how learners earn the badge.");
      }
      db.prepare("UPDATE courses SET status = 'in_review', rights_declared_at = ?, review_note = NULL, updated_at = ? WHERE id = ?")
        .run(now.toISOString(), now.toISOString(), id);
      return load(id);
    },

    withdraw(actor: Actor, id: string, now = new Date()): Course {
      const course = own(actor, id);
      if (course.status !== "in_review" && course.status !== "published") throw new AcademyError("INVALID_TRANSITION", "This course is already a draft.");
      db.prepare("UPDATE courses SET status = 'draft', updated_at = ? WHERE id = ?").run(now.toISOString(), id);
      return load(id);
    },

    /** The instructor marks a submission passed (the badge is earned) or needing work, with feedback. */
    review(actor: Actor, submissionId: string, input: Record<string, unknown>, now = new Date()): Submission {
      const row = db.prepare("SELECT * FROM submissions WHERE id = ?").get(submissionId);
      if (!row) throw new AcademyError("NOT_FOUND", "That submission does not exist.");
      const submission = toSubmission(row);
      own(actor, submission.courseId);
      if (submission.status !== "submitted") throw new AcademyError("INVALID_TRANSITION", "You've already given feedback on this submission.");
      const decision = input.decision;
      if (decision !== "passed" && decision !== "needs_work") throw new AcademyError("VALIDATION", "Choose Passed or Needs work.");
      const feedback = text(input.feedback, "your feedback", 1500, decision === "needs_work");
      db.prepare("UPDATE submissions SET status = ?, feedback = ?, reviewed_at = ?, updated_at = ? WHERE id = ?")
        .run(decision, feedback, now.toISOString(), now.toISOString(), submissionId);
      return toSubmission(db.prepare("SELECT * FROM submissions WHERE id = ?").get(submissionId)!);
    },

    /** The submitted file, for the course's instructor or the learner. */
    submissionFile(actor: Actor, submissionId: string) {
      const row = db.prepare("SELECT s.*, c.instructor_id FROM submissions s JOIN courses c ON c.id = s.course_id WHERE s.id = ?").get(submissionId);
      if (!row || (actor.userId !== String(row.instructor_id) && actor.userId !== String(row.learner_id))) {
        throw new AcademyError("NOT_FOUND", "That submission does not exist.");
      }
      const asset = vault.loadUnchecked(String(row.vault_asset_id));
      if (!asset) throw new AcademyError("NOT_FOUND", "That file is no longer available.");
      return asset;
    },

    // ---- Admins -------------------------------------------------------------

    reviewQueue(actor: Actor, status = "in_review"): Course[] {
      if (!isAdmin(actor)) throw new AcademyError("FORBIDDEN", "Only Rebook admins can review courses.");
      const wanted = ["in_review", "published", "rejected"].includes(status) ? status : "in_review";
      return db.prepare(`${courseSelect} WHERE c.status = ? ORDER BY c.updated_at`).all(wanted).map(toCourse);
    },

    decide(actor: Actor, id: string, input: Record<string, unknown>, now = new Date()): Course {
      if (!isAdmin(actor)) throw new AcademyError("FORBIDDEN", "Only Rebook admins can review courses.");
      const course = load(id);
      if (course.status !== "in_review") throw new AcademyError("INVALID_TRANSITION", "This course isn't waiting for review.");
      if (input.decision !== "approved" && input.decision !== "rejected") throw new AcademyError("VALIDATION", "Choose approve or reject.");
      const note = text(input.note, "a reason", 600, input.decision === "rejected");
      const at = now.toISOString();
      db.prepare(`UPDATE courses SET status = ?, review_note = ?, reviewed_by = ?, reviewed_at = ?, updated_at = ?,
        published_at = CASE WHEN ? = 'published' THEN COALESCE(published_at, ?) ELSE published_at END WHERE id = ?`)
        .run(input.decision === "approved" ? "published" : "rejected", note || null, actor.userId, at, at,
          input.decision === "approved" ? "published" : "rejected", at, id);
      return load(id);
    },

    grantInstructor(actor: Actor, handle: unknown, now = new Date()) {
      if (!isAdmin(actor)) throw new AcademyError("FORBIDDEN", "Only Rebook admins can grant teaching rights.");
      const row = db.prepare("SELECT user_id FROM creator_profiles WHERE handle = ?").get(String(handle ?? ""));
      if (!row) throw new AcademyError("NOT_FOUND", "No creator has that handle.");
      db.prepare("INSERT OR IGNORE INTO instructor_grants (user_id, granted_by, created_at) VALUES (?, ?, ?)")
        .run(String(row.user_id), actor.userId, now.toISOString());
      return { handle: String(handle), granted: true };
    },
  };
}

export type Academy = ReturnType<typeof createAcademy>;
