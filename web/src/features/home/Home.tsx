import type { ReactNode } from "react";
import { Link } from "react-router";
import { canBook, isAdmin, isCreator, isManager, useAuth } from "../../lib/auth.tsx";
import type { BookingSummary, HubOwnView, QueueItem, ReportItem, TrustStatus } from "../../lib/types.ts";
import { useApi } from "../../lib/useApi.ts";
import { BookingList } from "../marketplace/BookingsPage.tsx";
import { CheckCircleIcon, CircleIcon, SearchIcon, ShieldIcon, SparklesIcon } from "../../components/icons.tsx";
import { CopyButton, EmptyState, PageHead } from "../../components/ui.tsx";

const demoGalleries: Record<string, { title: string; photos: [string, string][] }> = {
  "demo-dlamini": {
    title: "Dlamini Car Wash campaign",
    photos: [
      ["dlamini-car-wash/sipho-and-wash-bay", "Sipho at the wash bay"],
      ["dlamini-car-wash/pressure-wash", "Exterior pressure wash"],
      ["dlamini-car-wash/interior-valet", "Interior valet"],
      ["dlamini-car-wash/finished-wash", "Finished wash"],
    ],
  },
  "demo-cashier": {
    title: "Dlamini Car Wash checkout",
    photos: [["dlamini-car-wash/cashier-checkout", "Serving a customer at checkout"]],
  },
  "demo-other-cashier": {
    title: "Kasi Corner Shop",
    photos: [["kasi-corner-shop/storefront", "The shopfront"], ["kasi-corner-shop/cashier", "Helping a shopper at the till"]],
  },
  "demo-lerato": {
    title: "Car wash pickup",
    photos: [["lerato-nkosi/customer-pickup", "Lerato picking up her car"]],
  },
};

function DemoGallery({ userId }: { userId: string }) {
  const gallery = demoGalleries[userId];
  if (!gallery) return null;
  return (
    <section className="card stack">
      <h2 style={{ margin: 0 }}>{gallery.title}</h2>
      <div className="portfolio demo-gallery">
        {gallery.photos.map(([path, caption]) => (
          <figure key={path}>
            <img src={`/assets/demo/${path}.jpg`} alt="" width={508} height={764} loading="lazy" />
            <figcaption>{caption}</figcaption>
          </figure>
        ))}
      </div>
      <p className="small muted">AI-generated demo images</p>
    </section>
  );
}

export function Home() {
  const { me, config } = useAuth();
  if (!me) return null;
  const first = me.displayName.split(" ")[0];
  if (isAdmin(me)) return <AdminHome name={first} />;
  if (isCreator(me)) return <CreatorHome name={first} />;
  const gallery = config.demoMode ? <DemoGallery userId={me.userId} /> : null;
  if (canBook(me)) return <BuyerHome name={first} manager={isManager(me)} gallery={gallery} />;
  return (
    <>
      <PageHead title="Hi " outline={first} sub={me.memberships[0]?.businessName} />
      <div className="stack-lg">
        {gallery}
        <section className="card stack">
          <h2 style={{ margin: 0 }}>Cashier account</h2>
          <p className="muted">Cashiers confirm one-time in-store campaign purchases for their own business only. The redemption screen is part of the campaign add-on and isn't in this release yet.</p>
        </section>
      </div>
    </>
  );
}

function CreatorHome({ name }: { name: string }) {
  const { data: hub } = useApi<HubOwnView>("/hub");
  const { data: bookings } = useApi<BookingSummary[]>("/bookings");
  const needsAction = (bookings ?? []).filter((booking) => ["requested", "accepted", "changes_requested"].includes(booking.status));
  const steps = hub ? [
    { done: Boolean(hub.profile), label: "Create your profile", to: "/app/hub" },
    { done: hub.checklist.portfolio, label: "Publish work from your Vault", to: "/app/hub" },
    { done: hub.checklist.service, label: "Add a priced service", to: "/app/hub" },
    { done: hub.checklist.published, label: "Make your page public", to: "/app/hub" },
  ] : [];
  const remaining = steps.filter((step) => !step.done).length;
  const url = hub?.profile ? `${window.location.origin}/c/${hub.profile.handle}` : "";

  return (
    <>
      <PageHead title="Hi " outline={name} sub="here's what's happening with your creative business" />
      <div className="stack-lg">
        <VerifyPrompt />
        {hub && remaining > 0 && (
          <section className="card tinted stack">
            <h2 style={{ margin: 0 }}>Get your Creator Hub live</h2>
            <p className="muted" style={{ marginTop: -8 }}>{remaining} step{remaining === 1 ? "" : "s"} to go. Then share one link for all your work.</p>
            <ul className="checklist">
              {steps.map((step) => (
                <li key={step.label} className={step.done ? "done" : "todo"}>
                  {step.done ? <CheckCircleIcon /> : <CircleIcon />}
                  {step.done ? step.label : <Link to={step.to}>{step.label}</Link>}
                </li>
              ))}
            </ul>
          </section>
        )}
        {hub?.profile?.published && (
          <section className="card stack">
            <h2 style={{ margin: 0 }}>Your Creator Hub is live</h2>
            <div className="copy-row"><input className="input" readOnly value={url} aria-label="Your public link" /><CopyButton text={url} /></div>
          </section>
        )}
        <section className="card">
          <div className="row-between" style={{ marginBottom: 8 }}>
            <h2 style={{ margin: 0 }}>Needs your attention</h2>
            <Link to="/app/bookings" className="small tap">All bookings</Link>
          </div>
          {needsAction.length ? <BookingList bookings={needsAction} /> : <p className="muted">Nothing waiting on you right now.</p>}
        </section>
        <div className="grid-2">
          <Link to="/app/vault" className="card list-link" style={{ alignItems: "flex-start" }}>
            <ShieldIcon width={28} height={28} style={{ color: "var(--primary-600)", flex: "none" }} />
            <span><span className="strong">Creator Vault</span><br /><span className="small muted">Back up originals with a fingerprint and export them any time.</span></span>
          </Link>
          <Link to="/app/studio" className="card list-link" style={{ alignItems: "flex-start" }}>
            <SparklesIcon width={28} height={28} style={{ color: "var(--primary-600)", flex: "none" }} />
            <span><span className="strong">Studio AI</span><br /><span className="small muted">Plan your next shoot or episode and get captions for each platform.</span></span>
          </Link>
        </div>
      </div>
    </>
  );
}

function BuyerHome({ name, manager, gallery }: { name: string; manager: boolean; gallery: ReactNode }) {
  const { data: bookings } = useApi<BookingSummary[]>("/bookings");
  const active = (bookings ?? []).filter((booking) => booking.status !== "approved");
  const review = active.filter((booking) => booking.status === "delivered");
  return (
    <>
      <PageHead title="Hi " outline={name} sub="find creators, follow bookings, approve work" actions={<Link className="btn btn-primary btn-sm" to="/creators">Find a creator</Link>} />
      <div className="stack-lg">
        <VerifyPrompt />
        {gallery}
        {review.length > 0 && (
          <section className="card tinted">
            <h2>Ready for your review</h2>
            <BookingList bookings={review} />
          </section>
        )}
        <section className="card">
          <div className="row-between" style={{ marginBottom: 8 }}>
            <h2 style={{ margin: 0 }}>Active bookings</h2>
            <Link to="/app/bookings" className="small tap">All bookings</Link>
          </div>
          {active.length ? <BookingList bookings={active} /> : (
            <EmptyState icon={<SearchIcon />} title="No active bookings" action={<Link className="btn btn-secondary" to="/creators">Browse creators</Link>}>
              Find a photographer, videographer or producer and book a service from their page.
            </EmptyState>
          )}
        </section>
        {manager && (
          <Link to="/app/studio" className="card list-link" style={{ alignItems: "flex-start" }}>
            <SparklesIcon width={28} height={28} style={{ color: "var(--primary-600)", flex: "none" }} />
            <span><span className="strong">Write a brief with Studio AI</span><br /><span className="small muted">Describe what you need and attach the approved brief when you book.</span></span>
          </Link>
        )}
      </div>
    </>
  );
}

/** Nudges anyone not yet fully verified; the marketplace runs on trust. */
function VerifyPrompt() {
  const { me } = useAuth();
  const { data } = useApi<TrustStatus>("/trust/me");
  if (!data) return null;
  const needsBusiness = Boolean(data.business) && !data.businessVerified;
  if (data.level === 2 && !needsBusiness) return null;
  const pending = data.identity?.status === "pending" || data.business?.verification?.status === "pending";
  const step = data.level === 0 ? "Confirm your email and phone" : data.level === 1 ? "Verify your ID" : "Verify your business";
  const why = isCreator(me) ? "Verified creators can publish services and get booked."
    : needsBusiness ? "Verified businesses get creators' trust, and can post jobs."
      : "Verified clients get faster yeses from creators.";
  return (
    <section className="card tinted stack-sm">
      <div className="row-between">
        <h2 style={{ margin: 0 }}>{pending ? "Verification in review" : step}</h2>
        <span className="meta">Level {data.level} of 2</span>
      </div>
      <p className="small">{pending ? "A Rebook reviewer is checking your documents. We'll show the result on the Verification page." : why}</p>
      {!pending && <Link className="btn btn-primary btn-sm" to="/app/verify" style={{ alignSelf: "flex-start" }}>Get verified</Link>}
    </section>
  );
}

function AdminHome({ name }: { name: string }) {
  const { data: queue } = useApi<QueueItem[]>("/admin/verifications?status=pending");
  const { data: reports } = useApi<ReportItem[]>("/admin/reports");
  return (
    <>
      <PageHead title="Hi " outline={name} sub="keep the marketplace trustworthy" />
      <div className="grid-2">
        <Link to="/app/admin/verifications" className="card list-link" style={{ alignItems: "flex-start" }}>
          <CheckCircleIcon width={28} height={28} style={{ color: "var(--wine)", flex: "none" }} />
          <span><span className="strong">{queue?.length ?? "…"} verification{queue?.length === 1 ? "" : "s"} waiting</span><br /><span className="small muted">Check IDs, selfies and business documents.</span></span>
        </Link>
        <Link to="/app/admin/reports" className="card list-link" style={{ alignItems: "flex-start" }}>
          <ShieldIcon width={28} height={28} style={{ color: "var(--wine)", flex: "none" }} />
          <span><span className="strong">{reports?.length ?? "…"} open report{reports?.length === 1 ? "" : "s"}</span><br /><span className="small muted">Profiles the community flagged.</span></span>
        </Link>
      </div>
    </>
  );
}
