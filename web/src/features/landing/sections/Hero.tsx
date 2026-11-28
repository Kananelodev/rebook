import { AnimatePresence, m, type Variants } from "motion/react";
import { Link } from "react-router";
import { Sparkle } from "../../../components/brand.tsx";
import { AudienceToggle } from "../AudienceToggle.tsx";
import { copy } from "../content.ts";
import { Badge, Chip, CreatorCard, Secured } from "../faux.tsx";
import { heroGroup, heroLead, heroSupport } from "../motion.ts";
import type { Audience } from "../useAudience.ts";

export function Hero({ audience, onAudience }: { audience: Audience; onAudience: (next: Audience) => void }) {
  const text = copy[audience].hero;
  return (
    <section className="hero-poster lp-hero" aria-labelledby="hero-title">
      <div className="container lp-hero-grid">
        <div className="lp-hero-copy">
          <AudienceToggle audience={audience} onChange={onAudience} />
          {/* Two dense headlines in one box: the old copy leaves before the new one arrives. */}
          <AnimatePresence mode="wait">
            <m.div key={audience} variants={heroGroup} initial="hidden" animate="show" exit="exit">
              <h1 id="hero-title" aria-label={text.label}>
                <m.span className="lp-line" variants={heroLead} aria-hidden="true">{text.solid}</m.span>
                <m.span className="lp-line" variants={heroLead} aria-hidden="true">
                  <span className="outline" data-text={text.outline}>{text.outline}</span>
                </m.span>
              </h1>
              <m.p className="serif tagline" variants={heroSupport}>{text.tagline}</m.p>
              <m.p className="lede" variants={heroSupport} style={{ marginTop: 14 }}>{text.lede}</m.p>
              <m.div className="row lp-ctas" variants={heroSupport}>
                <Link to={text.primary.to} className="btn btn-primary">{text.primary.label}</Link>
                <Link to={text.secondary.to} className="btn btn-outline-light">{text.secondary.label}</Link>
              </m.div>
            </m.div>
          </AnimatePresence>
        </div>
        <div className="lp-hero-art" aria-hidden="true">
          {/* The art crossfades: the old composition leaves the layout at once while the new one lands. */}
          <AnimatePresence mode="popLayout">
            <m.div key={audience} className="lp-stack" initial="hidden" animate="show" exit={{ opacity: 0, transition: { duration: 0.14 } }}
              variants={artGroup}>
              {audience === "business" ? <BusinessArt /> : <CreatorArt />}
            </m.div>
          </AnimatePresence>
          <Sparkle className="lp-hero-spark" size={54} color="var(--white)" />
        </div>
      </div>
      <p className="sr-only">
        {audience === "business"
          ? "Example: verified creators with ratings and prices, and a booking whose payment is held until you approve."
          : "Example: a business invites you to apply for a job, and the payment is secured when you're hired."}
      </p>
    </section>
  );
}

// The art follows the headline (0.25s in); cards land on a spring, back to front, with shrinking gaps.
const artGroup = { hidden: {}, show: { transition: { delayChildren: 0.25 } } };
const card = (index: number): { variants: Variants } => ({
  variants: {
    hidden: { opacity: 0, y: 40, rotate: 0 },
    show: { opacity: 1, y: 0, rotate: [-4, 3, -2][index] ?? 0, transition: { type: "spring" as const, duration: 0.7, bounce: 0.15, delay: [0, 0.1, 0.17][index] } },
  },
});

function BusinessArt() {
  return (
    <>
      <m.div className="lp-float lp-float-a" {...card(0)}><CreatorCard who="naledi" /></m.div>
      <m.div className="lp-float lp-float-b" {...card(1)}><CreatorCard who="thando" /></m.div>
      <m.div className="lp-float lp-float-c" {...card(2)}><Secured /></m.div>
    </>
  );
}

function CreatorArt() {
  return (
    <>
      <m.div className="lp-float lp-float-a" {...card(0)}>
        <div className="lp-card lp-invite">
          <span className="caption">INVITED TO APPLY</span>
          <span className="strong">Photos for our new valet bay</span>
          <span className="small muted">Dlamini Car Wash · Soweto · due in 3 weeks</span>
          <span className="lp-card-meta"><Badge kind="business" /><span className="strong">Budget R1 500</span></span>
        </div>
      </m.div>
      <m.div className="lp-float lp-float-b" {...card(1)}>
        <div className="lp-card lp-invite">
          <span className="row" style={{ gap: 8 }}><Chip tone="ok">Hired</Chip><span className="strong">R1 400</span></span>
          <span className="small muted">Your quote, locked in the booking terms.</span>
        </div>
      </m.div>
      <m.div className="lp-float lp-float-c" {...card(2)}><Secured text="Payment secured before you start" /></m.div>
    </>
  );
}

