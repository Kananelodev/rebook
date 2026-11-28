import { Link } from "react-router";
import { money } from "../../lib/format.ts";
import { Avatar } from "../../components/Avatar.tsx";
import type { PublicHub } from "../../lib/types.ts";
import { BriefcaseIcon, ClockIcon, ExternalIcon, ImageIcon, MapPinIcon } from "../../components/icons.tsx";
import { EmptyState } from "../../components/ui.tsx";

/**
 * The public Creator Hub. The editor's preview renders this same component,
 * so the preview always matches the public page.
 */
export function HubView({ hub, preview = false }: { hub: PublicHub; preview?: boolean }) {
  return (
    <div className="stack-lg">
      <section className="stack">
        <div className="hub-head">
          <Avatar name={hub.displayName} src={hub.avatarUrl} />
          <div className="stack-sm" style={{ gap: 2 }}>
            <h1 style={{ fontSize: 28 }}>{hub.displayName}</h1>
            <span className="muted">{hub.discipline}</span>
            <span className="row small muted" style={{ gap: 12 }}>
              {hub.location && <span className="row" style={{ gap: 4 }}><MapPinIcon width={16} />{hub.location}</span>}
              <span className="row" style={{ gap: 4 }}><BriefcaseIcon width={16} />
                {hub.completedJobs} completed job{hub.completedJobs === 1 ? "" : "s"} on Rebook</span>
            </span>
          </div>
        </div>
        {hub.bio && <p style={{ maxWidth: "68ch", whiteSpace: "pre-line" }}>{hub.bio}</p>}
        {hub.links.length > 0 && (
          <div className="row">
            {hub.links.map((link) => (
              <a key={link.url} className="btn btn-ghost btn-sm" href={link.url} target="_blank" rel="noopener noreferrer nofollow">
                {link.label}<ExternalIcon />
              </a>
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="work">
        <h2 id="work" style={{ marginBottom: 12 }}>Work</h2>
        {hub.items.length === 0 ? (
          <div className="card"><EmptyState icon={<ImageIcon />} title="No published work yet" /></div>
        ) : (
          <div className="portfolio">
            {hub.items.map((item) => (
              <figure key={item.id}>
                <img src={item.mediaUrl} alt={item.title} loading="lazy" />
                <figcaption><span className="strong">{item.title}</span>{item.caption && <><br /><span className="muted">{item.caption}</span></>}</figcaption>
              </figure>
            ))}
          </div>
        )}
      </section>

      <section aria-labelledby="services">
        <h2 id="services" style={{ marginBottom: 12 }}>Services</h2>
        {hub.services.length === 0 ? (
          <div className="card"><EmptyState icon={<BriefcaseIcon />} title="No services listed yet" /></div>
        ) : (
          <div className="grid-2">
            {hub.services.map((service) => (
              <article key={service.id} className="card service">
                <div className="row-between" style={{ alignItems: "flex-start" }}>
                  <h3 style={{ margin: 0 }}>{service.title}</h3>
                  <span className="price">{money(service.priceCents, service.currency)}</span>
                </div>
                {service.description && <p className="muted">{service.description}</p>}
                <dl className="ledger small" style={{ margin: 0 }}>
                  <div><dt className="muted">You get</dt><dd style={{ margin: 0, textAlign: "right" }}>{service.deliverables}</dd></div>
                  <div><dt className="muted">Usage rights</dt><dd style={{ margin: 0, textAlign: "right" }}>{service.usageRights}</dd></div>
                  <div><dt className="muted row" style={{ gap: 4 }}><ClockIcon width={14} />Turnaround</dt><dd style={{ margin: 0 }}>{service.turnaroundDays} days</dd></div>
                </dl>
                {preview ? (
                  <span className="btn btn-primary" aria-disabled="true">Book this service</span>
                ) : (
                  <Link className="btn btn-primary" to={`/c/${hub.handle}/book/${service.id}`}>Book this service</Link>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
