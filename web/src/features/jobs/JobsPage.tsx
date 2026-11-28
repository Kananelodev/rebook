import { useState } from "react";
import { Link } from "react-router";
import { isCreator, isManager, useAuth } from "../../lib/auth.tsx";
import { categories, categoryLabel } from "../../lib/catalog.ts";
import { date, money } from "../../lib/format.ts";
import type { Job, MyApplication } from "../../lib/types.ts";
import { useApi } from "../../lib/useApi.ts";
import { BriefcaseIcon, ClockIcon, MapPinIcon, PlusIcon } from "../../components/icons.tsx";
import { EmptyState, ErrorState, PageHead, PageLoader, StatusChip } from "../../components/ui.tsx";

export const applicationLabel: Record<string, string> = {
  submitted: "Sent", shortlisted: "Shortlisted", hired: "Hired", declined: "Not selected", withdrawn: "Withdrawn",
};
export const applicationTone: Record<string, string> = {
  submitted: "requested", shortlisted: "accepted", hired: "approved", declined: "changes_requested", withdrawn: "changes_requested",
};
const jobLabel: Record<string, string> = { open: "Open", hired: "Hired", closed: "Closed" };
const jobTone: Record<string, string> = { open: "accepted", hired: "approved", closed: "changes_requested" };

export function JobsPage() {
  const { me } = useAuth();
  if (isManager(me)) return <BusinessJobs />;
  if (isCreator(me)) return <CreatorJobs />;
  return (
    <div className="card"><EmptyState icon={<BriefcaseIcon />} title="Jobs are for creators and businesses">
      Businesses post jobs here and creators apply to them.
    </EmptyState></div>
  );
}

function BusinessJobs() {
  const { data, error, loading, reload } = useApi<Job[]>("/jobs?mine=1");
  if (loading && !data) return <PageLoader />;
  return (
    <>
      <PageHead title="Jobs" sub="Post what you need. Verified creators apply with a price, and you choose who to hire."
        actions={<Link className="btn btn-primary btn-sm" to="/app/jobs/new"><PlusIcon />Post a job</Link>} />
      {error && <ErrorState error={error} retry={reload} />}
      <div className="card">
        {data && data.length === 0 ? (
          <EmptyState icon={<BriefcaseIcon />} title="No jobs posted yet"
            action={<Link className="btn btn-primary" to="/app/jobs/new">Post your first job</Link>}>
            Describe the work, your budget and your deadline. Creators who fit will apply.
          </EmptyState>
        ) : (
          <div>{data?.map((job) => (
            <JobRow key={job.id} job={job} extra={
              <>
                <StatusChip status={jobTone[job.status]!} label={jobLabel[job.status]} />
                {job.status === "open" && <span className="small muted">{job.applicationCount ?? 0} applicant{job.applicationCount === 1 ? "" : "s"}</span>}
              </>
            } />
          ))}</div>
        )}
      </div>
    </>
  );
}

function CreatorJobs() {
  const [tab, setTab] = useState<"open" | "mine">("open");
  const [category, setCategory] = useState("");
  const jobs = useApi<Job[]>(tab === "open" ? `/jobs${category ? `?category=${category}` : ""}` : null);
  const mine = useApi<MyApplication[]>("/applications/mine");
  const invitations = useApi<Job[]>("/invitations");
  const appliedTo = new Map((mine.data ?? []).map((application) => [application.jobId, application]));
  return (
    <>
      <PageHead title="Jobs" sub="Businesses looking for creators right now. Apply with your price and your best work." />
      <div className="tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === "open"} onClick={() => setTab("open")}>Open jobs</button>
        <button type="button" role="tab" aria-selected={tab === "mine"} onClick={() => setTab("mine")}>
          My applications{mine.data?.length ? ` (${mine.data.length})` : ""}
        </button>
      </div>
      {tab === "open" ? (
        <div className="stack">
          {Boolean(invitations.data?.length) && (
            <section className="card stack-sm" aria-labelledby="invites-heading">
              <h2 id="invites-heading" style={{ margin: 0 }}>Invited to apply</h2>
              <p className="small muted" style={{ margin: 0 }}>These businesses saw your Creator Hub and asked you to apply.</p>
              <div>{invitations.data!.map((job) => <JobRow key={job.id} job={job} />)}</div>
            </section>
          )}
          <div className="pill-scroll" role="group" aria-label="Category">
            <button type="button" className={`pill${category ? "" : " on"}`} aria-pressed={!category} onClick={() => setCategory("")}>All</button>
            {categories.map((entry) => (
              <button key={entry.id} type="button" className={`pill${category === entry.id ? " on" : ""}`} aria-pressed={category === entry.id}
                onClick={() => setCategory(category === entry.id ? "" : entry.id)}>{entry.label}</button>
            ))}
          </div>
          {jobs.error && <ErrorState error={jobs.error} retry={jobs.reload} />}
          <div className="card">
            {jobs.loading && !jobs.data ? <PageLoader /> : jobs.data?.length === 0 ? (
              <EmptyState icon={<BriefcaseIcon />} title="No open jobs here yet">
                New jobs appear as businesses post them. Keep your Creator Hub up to date so you're ready to apply.
              </EmptyState>
            ) : (
              <div>{jobs.data?.map((job) => {
                const applied = appliedTo.get(job.id);
                return <JobRow key={job.id} job={job} extra={applied && applied.status !== "withdrawn"
                  ? <StatusChip status={applicationTone[applied.status]!} label={`Applied · ${applicationLabel[applied.status]}`} /> : undefined} />;
              })}</div>
            )}
          </div>
        </div>
      ) : (
        <div className="card">
          {mine.data?.length === 0 ? (
            <EmptyState icon={<BriefcaseIcon />} title="No applications yet">Open a job and apply with your price and your best work.</EmptyState>
          ) : (
            <ul className="list">
              {mine.data?.map((application) => (
                <li key={application.id}>
                  <Link className="list-link" to={`/app/jobs/${application.jobId}`}>
                    <span className="grow">
                      <span className="strong">{application.jobTitle}</span><br />
                      <span className="small muted">{application.businessName} · your quote {money(application.quoteCents)}</span>
                    </span>
                    <StatusChip status={applicationTone[application.status]!} label={applicationLabel[application.status]} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </>
  );
}

export function JobRow({ job, extra }: { job: Job; extra?: React.ReactNode }) {
  return (
    <Link to={`/app/jobs/${job.id}`} className="job-row">
      <span className="row-between" style={{ alignItems: "flex-start", gap: 12 }}>
        <span className="strong">{job.title}</span>
        <span className="budget">{money(job.budgetCents)}</span>
      </span>
      <span className="facts">
        <span>{job.businessName}</span>
        <span>{categoryLabel(job.category)}</span>
        {(job.location || job.province) && <span><MapPinIcon width={13} />{[job.location, job.province].filter(Boolean).join(", ")}</span>}
        <span><ClockIcon width={13} />Due {date(job.deadline)}</span>
      </span>
      {extra && <span className="row" style={{ gap: 10 }}>{extra}</span>}
    </Link>
  );
}
