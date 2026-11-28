import type { ReactNode } from "react";
import { Link } from "react-router";
import { money } from "../../lib/format.ts";
import type { PublicHub } from "../../lib/types.ts";
import { ExternalIcon, GradCapIcon, ImageIcon } from "../../components/icons.tsx";
import { EmptyState, Rating, VerifiedBadge } from "../../components/ui.tsx";
import { categoryLabel } from "../../lib/catalog.ts";
import { date } from "../../lib/format.ts";
import { Sparkle, Stage } from "../../components/brand.tsx";

/**
 * The public Creator Hub. The editor's preview renders this same component,
 * so the preview always matches the public page.
 */
export function HubView({ hub, preview = false, itemAction }: { hub: PublicHub; preview?: boolean; itemAction?: (itemId: string) => ReactNode }) {
  const bookable = hub.services.length > 0;
  const bookTo = hub.services.length === 1 ? `/c/${hub.handle}/book/${hub.services[0]!.id}` : "#services";
  return (
    <div className="stack-lg">
      <Stage photo={hub.avatarUrl ?? "hub"} height={300} spark="var(--blue)"
        note={bookable ? <span className="bubble bubble-ink" style={{ fontSize: "var(--fs-micro)" }}>open for bookings</span> : undefined} />

      <section className="stack-sm" style={{ gap: 4 }}>
        {/* In the editor's preview the page already has its own h1. */}
        {preview ? <h2 style={{ fontSize: "var(--fs-headline)", margin: 0 }}>{hub.displayName}</h2> : <h1 style={{ fontSize: "var(--fs-headline)" }}>{hub.displayName}</h1>}
        {Boolean(hub.idVerified || hub.reviews?.count) && (
          <div className="row" style={{ gap: 10 }}>
            <VerifiedBadge verified={hub.idVerified} />
            <Rating value={hub.reviews?.average} count={hub.reviews?.count} />
          </div>
        )}
        {hub.discipline && <p className="serif-lg" style={{ color: "var(--wine)" }}>{hub.discipline.toLowerCase()}</p>}
        {(hub.location || hub.province || hub.category) && (
          <p className="meta muted">{[categoryLabel(hub.category), hub.location || hub.province].filter(Boolean).join(" · ")}</p>
        )}
        {hub.sample && <p className="meta" style={{ color: "var(--wine)" }}>Sample profile · AI-generated photos</p>}
      </section>

      <div className="grid-3" style={{ gap: 8 }}>
        <div className="stat tile-linen"><span className="value">{hub.items.length}</span><span className="label">portfolio pieces</span></div>
        <div className="stat tile-sky"><span className="value">{hub.completedJobs}</span><span className="label">jobs done on rebook</span></div>
        <div className="stat tile-wine"><span className="value">{hub.services.length}</span><span className="label">services</span></div>
      </div>

      {hub.bio && <p style={{ maxWidth: "62ch", whiteSpace: "pre-line" }}>{hub.bio}</p>}
      {hub.badges && hub.badges.length > 0 && (
        <section aria-labelledby="badges-title" className="stack-sm">
          <h2 id="badges-title" style={{ fontSize: "var(--fs-body)", margin: 0 }}>Rebook Academy</h2>
          <ul className="badge-list">
            {hub.badges.map((badge) => (
              <li key={badge.courseId}>
                <Link to={`/academy/${badge.courseId}`} className="academy-badge">
                  <GradCapIcon width={18} height={18} />
                  <span><span className="strong">{badge.title}</span><br /><span className="small muted">Passed · taught by {badge.instructorName}</span></span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {hub.links.length > 0 && (
        <div className="row" style={{ gap: 8 }}>
          {hub.links.map((link) => (
            <a key={link.url} className="btn btn-secondary btn-sm" href={link.url} target="_blank" rel="noopener noreferrer nofollow">
              {link.label}<ExternalIcon />
            </a>
          ))}
        </div>
      )}

      <section aria-labelledby="work">
        <h2 id="work" style={{ fontSize: "var(--fs-body)", marginBottom: 10 }}>Portfolio</h2>
        {hub.items.length === 0 ? (
          <div className="card"><EmptyState icon={<ImageIcon />} title="No published work yet" /></div>
        ) : (
          <div className="portfolio">
            {hub.items.map((item) => (
              <figure key={item.id}>
                <img src={item.mediaUrl} alt={item.title} loading="lazy" />
                <figcaption><span className="strong">{item.title}</span>{item.caption && <><br /><span className="muted">{item.caption}</span></>}{itemAction?.(item.id)}</figcaption>
              </figure>
            ))}
          </div>
        )}
      </section>

      {hub.reviews && hub.reviews.count > 0 && (
        <section aria-labelledby="reviews-title" className="stack">
          <h2 id="reviews-title" style={{ fontSize: "var(--fs-body)", margin: 0 }}>
            Reviews <span className="subtle" style={{ fontWeight: 500 }}>· from clients who booked on Rebook</span>
          </h2>
          {hub.reviews.recent.map((review) => (
            <figure key={review.bookingId} className="card stack-sm" style={{ margin: 0 }}>
              <Rating value={review.rating} count={1} />
              {review.comment && <blockquote className="review-quote">“{review.comment}”</blockquote>}
              <figcaption className="small muted">{review.reviewerName ?? "A client"} · {date(review.createdAt)}</figcaption>
              {review.reply && <p className="review-reply"><span className="strong">{hub.displayName} replied:</span> {review.reply}</p>}
            </figure>
          ))}
        </section>
      )}

      <section aria-labelledby="services-title" id="services">
        <h2 id="services-title" style={{ fontSize: "var(--fs-body)", marginBottom: 2 }}>Services</h2>
        {!bookable ? (
          <p className="muted small" style={{ paddingTop: 8 }}>No services listed yet.</p>
        ) : (
          <div>
            {hub.services.map((service) => (
              <div key={service.id} className="service-row">
                <div className="stack-sm grow" style={{ gap: 2 }}>
                  <span className="strong">{service.title}</span>
                  <span className="small">{service.deliverables}</span>
                  <span className="small muted">Delivered in {service.turnaroundDays} days · usage: {service.usageRights}</span>
                  {service.description && <span className="small muted">{service.description}</span>}
                  {preview ? (
                    <span className="btn btn-secondary btn-sm" aria-disabled="true" style={{ alignSelf: "flex-start", marginTop: 8 }}>Book this</span>
                  ) : (
                    <Link className="btn btn-secondary btn-sm" to={`/c/${hub.handle}/book/${service.id}`} style={{ alignSelf: "flex-start", marginTop: 8 }}>Book this</Link>
                  )}
                </div>
                <span className="price">{money(service.priceCents, service.currency)}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      {bookable && (preview ? (
        <span className="btn btn-primary btn-block" aria-disabled="true">Book my services <Sparkle size={16} /></span>
      ) : bookTo.startsWith("#") ? (
        <a className="btn btn-primary btn-block" href={bookTo}>Book my services <Sparkle size={16} /></a>
      ) : (
        <Link className="btn btn-primary btn-block" to={bookTo}>Book my services <Sparkle size={16} /></Link>
      ))}
    </div>
  );
}
