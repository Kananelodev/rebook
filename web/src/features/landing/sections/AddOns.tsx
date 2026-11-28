import { m } from "motion/react";
import { Link } from "react-router";
import { photoFill, Sparkle } from "../../../components/brand.tsx";
import { copy } from "../content.ts";
import { easeOut, reveal } from "../motion.ts";
import type { Audience } from "../useAudience.ts";

type Tile = { tag: string; title: string; body: string; tone: string; tagColor?: string; to?: string; photo?: string };

const tiles: Record<Audience, Tile[]> = {
  business: [
    { tag: "Studio AI", title: "Brief in minutes", body: "Describe your product and goal; get a creative brief you edit and approve, then attach it to a booking or job.", tone: "tile-sky" },
    { tag: "Jobs", title: "Post once, choose well", body: "Verified creators apply with a price and their best work. Shortlist, compare and hire in a tap.", tone: "tile-wine", tagColor: "var(--wine-tint)" },
    { tag: "", title: "", body: "", tone: "", photo: "studio" },
    { tag: "Payments", title: "Every rand on record", body: "What you paid, for which job, with the terms you agreed. Export it for your books. Simulated for now.", tone: "tile-linen", tagColor: "var(--wine)" },
    { tag: "Reviews", title: "Know before you book", body: "Ratings come only from clients who booked and approved the work.", tone: "tile-ink", tagColor: "var(--sky)" },
  ],
  creators: [
    { tag: "Vault", title: "Protect your work", body: "Each upload gets a dated SHA-256 fingerprint, so you can show it hasn't changed. Export everything, any time.", tone: "tile-ink", tagColor: "var(--sky)" },
    { tag: "Creator Hub", title: "A profile you own", body: "Portfolio, services, reviews and Academy badges on one link that no algorithm can take away.", tone: "tile-linen", tagColor: "var(--wine)" },
    { tag: "", title: "", body: "", tone: "", photo: "studio" },
    { tag: "Studio AI", title: "Plan any project", body: "Describe your idea, budget and kit. Get a shoot plan, schedule and captions. You edit and approve every word.", tone: "tile-sky" },
    { tag: "Earnings", title: "R3 860", body: "Every approved job on record, ready to export. Sample figure.", tone: "tile-wine", tagColor: "var(--wine-tint)" },
  ],
};

export function AddOns({ audience }: { audience: Audience }) {
  const text = copy[audience].addons;
  return (
    <section className="section lp-addons" aria-labelledby="addons-title">
      <div className="container">
        <m.h2 id="addons-title" className="display-mixed" {...reveal}>
          {text.title[0]}<br /><span className="serif" style={{ color: "var(--wine)" }}>{text.title[1]}</span>
        </m.h2>
        {/* One entrance for the grid; the tiles arrive with it, a beat apart. */}
        <m.div className="bento" initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.15 }}
          variants={{ hidden: {}, show: { transition: { staggerChildren: 0.06 } } }}>
          {tiles[audience].map((tile, index) => tile.photo ? (
            <m.article key={index} aria-hidden="true" style={{ ...photoFill(tile.photo), justifyContent: "flex-end" }}
              variants={{ hidden: { opacity: 0 }, show: { opacity: 1, transition: { duration: 0.5 } } }}>
              <p className="bubble bubble-sky" style={{ fontSize: "var(--fs-body)" }}>
                {audience === "business" ? <>local work, <span className="serif">local faces</span></> : <>your work, <span className="serif">not your follower count</span></>}
              </p>
            </m.article>
          ) : (
            <m.article key={index} className={tile.tone}
              variants={{ hidden: { opacity: 0, y: 18 }, show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: easeOut } } }}>
              <span className="tag" style={tile.tagColor ? { color: tile.tagColor } : undefined}>{tile.tag}</span>
              <div>
                {tile.tag === "Earnings" ? <p className="poster" style={{ fontSize: "var(--fs-numeral)", margin: 0, textTransform: "none" }}>{tile.title}</p> : <h3>{tile.title}</h3>}
                <p>{tile.body}</p>
              </div>
            </m.article>
          ))}
        </m.div>
        {audience === "creators" && (
          <ol className="myths lp-myths">
            <li><span className="n" aria-hidden="true">01</span><p><strong>"Big following first."</strong> The bakery down the road will pay for ten good photos this week.</p></li>
            <li><span className="n" aria-hidden="true">02</span><p><strong>"Your account is your business."</strong> One ban and it's gone. Your Vault and earnings record stay with you.</p></li>
          </ol>
        )}
      </div>
    </section>
  );
}

export function FinalCta({ audience, onSwitch }: { audience: Audience; onSwitch: () => void }) {
  const text = copy[audience];
  return (
    <>
      <section className="section lp-final" aria-labelledby="join-title">
        <div className="container">
          <p className="meta">Free to start · Payments simulated in this early version</p>
          <h2 id="join-title" className="poster poster-light" aria-label="Rebook">
            <span aria-hidden="true">RE<span className="outline" style={{ WebkitTextStrokeWidth: 3 }}>BOOK</span></span>
          </h2>
          <p className="serif lp-final-line">{text.final.title.toLowerCase()}.</p>
          <div className="row lp-ctas" style={{ justifyContent: "center" }}>
            <Link to={text.final.cta.to} className="btn btn-light">{text.final.cta.label}</Link>
            <Link to={text.final.alt.to} className="btn btn-outline-light">{text.final.alt.label}</Link>
          </div>
        </div>
        <Sparkle size={44} color="var(--white)" style={{ position: "absolute", left: "10%", top: 60 }} />
        <Sparkle size={30} color="var(--sky)" style={{ position: "absolute", right: "12%", bottom: 70 }} />
      </section>
      <div className="lp-cross">
        <div className="container row-between">
          <span className="strong">{text.cross.text}</span>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onSwitch}>{text.cross.action} →</button>
        </div>
      </div>
    </>
  );
}
