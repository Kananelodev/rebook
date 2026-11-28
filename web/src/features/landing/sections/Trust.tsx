import { m } from "motion/react";
import { copy } from "../content.ts";
import { Badge, people, Stars } from "../faux.tsx";
import { reveal, stamp, stampSpring } from "../motion.ts";
import type { Audience } from "../useAudience.ts";

/** A card whose badge stamps on as it scrolls in. The card is still; the badge is the lead. */
function StampCard({ name, line, avatar, kind, delay, you }: {
  name: string; line: string; avatar?: string; kind: "id" | "business"; delay: number; you?: boolean;
}) {
  return (
    <div className={`lp-trust-card${you ? " you" : ""}`}>
      {avatar ? <img className="lp-avatar" src={avatar} alt="" /> : <span className="lp-avatar lp-avatar-you">You</span>}
      <div className="stack-sm" style={{ gap: 2 }}>
        <span className="strong">{name}</span>
        <span className="small muted">{line}</span>
        {kind === "id" && !you && <Stars />}
      </div>
      <m.span className="lp-stamp" variants={stamp} transition={{ ...stampSpring, delay }}><Badge kind={kind} /></m.span>
    </div>
  );
}

export function Trust({ audience }: { audience: Audience }) {
  const text = copy[audience].trust;
  return (
    <section className="section lp-trust" aria-labelledby="trust-title">
      <div className="container lp-split">
        <div>
          <m.div {...reveal}>
            <h2 id="trust-title" className="display">{text.title[0]} <span className="outline outline-ink">{text.title[1]}</span></h2>
            <p className="lp-sub">{text.sub}</p>
          </m.div>
          <dl className="lp-points">
            {text.points.map(([term, detail]) => (
              <div key={term}><dt>{term}</dt><dd>{detail}</dd></div>
            ))}
          </dl>
        </div>
        {/* Gaps shrink (0, 120, 200ms) so the three stamps read as one wave, not a queue. */}
        <m.div className="lp-trust-cards" aria-hidden="true" initial="hidden" whileInView="show" viewport={{ once: true, amount: 0.5 }}>
          {audience === "business" ? (
            <>
              <StampCard name={people.thando.name} line="Photographer · Soweto" avatar={people.thando.avatar} kind="id" delay={0} />
              <StampCard name={people.naledi.name} line="Podcast producer · Durban" avatar={people.naledi.avatar} kind="id" delay={0.12} />
              <StampCard name="Dlamini Car Wash" line="Registered business · Soweto" avatar={people.sipho.avatar} kind="business" delay={0.2} />
            </>
          ) : (
            <>
              <StampCard name="Your name" line="Photographer · your area" kind="id" delay={0} you />
              <div className="lp-trust-note">
                <span className="caption">SEARCH: PHOTOGRAPHY · GAUTENG</span>
                <span className="strong">Verified creators are shown first</span>
              </div>
              <StampCard name="Dlamini Car Wash" line="Who's booking you, checked too" avatar={people.sipho.avatar} kind="business" delay={0.16} />
            </>
          )}
        </m.div>
      </div>
      <p className="sr-only">
        {audience === "business"
          ? "Example: creators carry an ID verified badge and businesses a Business verified badge."
          : "Example: your profile gets an ID verified badge, and you can see that the business booking you is verified too."}
      </p>
    </section>
  );
}
