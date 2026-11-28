import { useRef, useState, type ReactNode } from "react";
import { AnimatePresence, m, useMotionValueEvent, useScroll } from "motion/react";
import { copy } from "../content.ts";
import { Badge, Chip, CreatorCard, Fingerprint, FauxButton, Phone, SearchBar, Secured, Stars } from "../faux.tsx";
import { easeOut, reveal } from "../motion.ts";
import type { Audience } from "../useAudience.ts";

interface Step { title: string; body: string; screen: ReactNode }

const steps: Record<Audience, Step[]> = {
  business: [
    {
      title: "Find someone you can trust",
      body: "Search by category, area and price. Every profile shows real work, reviews from people who booked, and whether their ID is verified.",
      screen: <><SearchBar text="Photography · Gauteng" /><CreatorCard who="thando" /><CreatorCard who="naledi" /></>,
    },
    {
      title: "Book a service, or post a job",
      body: "Book straight from their profile, or post a job and choose from the verified creators who apply with a price.",
      screen: (
        <div className="lp-panel">
          <span className="caption">BOOKING TERMS</span>
          <span className="strong">Small business photo shoot</span>
          <div className="ledger small"><div><span>Fee</span><span className="strong">R500.00</span></div><div><span>Deadline</span><span>Friday</span></div><div><span>Usage</span><span>Website and social</span></div></div>
          <FauxButton>Send booking request</FauxButton>
        </div>
      ),
    },
    {
      title: "Your payment is held",
      body: "When the creator accepts, the terms lock and your payment is secured. It's only released when you approve the work.",
      screen: (
        <div className="lp-panel">
          <span className="row" style={{ gap: 8 }}><Chip tone="info">Accepted</Chip><span className="small muted">Thando is working on it</span></span>
          <Secured />
          <span className="small muted">Terms locked: R500 · Friday · website and social</span>
        </div>
      ),
    },
    {
      title: "Approve, then review",
      body: "Open the delivered files, ask for changes if you need them, approve, and leave a review that helps the next business.",
      screen: (
        <div className="lp-panel">
          <Fingerprint name="valet-bay-01.jpg" />
          <Fingerprint name="valet-bay-02.jpg" />
          <span className="row" style={{ gap: 8 }}><Chip tone="ok">Approved</Chip><Stars /></span>
          <span className="review-quote small">“Our regulars recognised themselves in the photos.”</span>
        </div>
      ),
    },
  ],
  creators: [
    {
      title: "Get found, or get invited",
      body: "Businesses find you in the directory, or AI suggests you for their job and they invite you to apply.",
      screen: (
        <div className="lp-panel">
          <span className="caption">INVITED TO APPLY</span>
          <span className="strong">Photos for our new valet bay</span>
          <span className="small muted">Dlamini Car Wash · Soweto</span>
          <span className="lp-card-meta"><Badge kind="business" /><span className="strong small">Budget R1 500</span></span>
        </div>
      ),
    },
    {
      title: "Apply with your price",
      body: "Say how you'd do it, set your price and attach your best work. Your price, not ours.",
      screen: (
        <div className="lp-panel">
          <span className="caption">YOUR PRICE</span>
          <span className="lp-field">R 1 400</span>
          <span className="caption">WHY YOU?</span>
          <span className="lp-field small">I shoot at car washes most weekends…</span>
          <FauxButton>Send application</FauxButton>
        </div>
      ),
    },
    {
      title: "Hired, and the money is secured",
      body: "When they hire you, the job's terms lock and the payment is secured before you lift a camera.",
      screen: (
        <div className="lp-panel">
          <span className="row" style={{ gap: 8 }}><Chip tone="ok">Hired</Chip><span className="strong">R1 400</span></span>
          <Secured text="Payment secured before you start" />
        </div>
      ),
    },
    {
      title: "Deliver, get paid, get reviewed",
      body: "Deliver through Rebook. Every file is fingerprinted in your Vault, the payout lands in your earnings record, and the review builds your name.",
      screen: (
        <div className="lp-panel">
          <Fingerprint name="valet-bay-01.jpg" />
          <div className="ledger small"><div><span>Your fee</span><span>R1 400.00</span></div><div><span>Platform fee (10%)</span><span>−R140.00</span></div><div className="total"><span>Payout</span><span>R1 260.00</span></div></div>
          <span className="row" style={{ gap: 8 }}><Stars /><span className="badge-sim">Sample</span></span>
        </div>
      ),
    },
  ],
};

/**
 * The core set piece. On wide screens the phone sticks while the steps scroll
 * past, and its screen follows the step in view. On phones (and with reduced
 * motion) each step simply shows its own screen.
 */
export function HowItWorks({ audience }: { audience: Audience }) {
  const text = copy[audience].how;
  const list = steps[audience];
  const target = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const { scrollYProgress } = useScroll({ target, offset: ["start 60%", "end 60%"] });
  useMotionValueEvent(scrollYProgress, "change", (progress) => {
    setActive(Math.min(list.length - 1, Math.max(0, Math.floor(progress * list.length))));
  });

  return (
    <section className="section lp-how" aria-labelledby="how-title">
      <div className="container">
        <m.div {...reveal}>
          <h2 id="how-title" className="display">{text.title[0]} <span className="outline outline-ink">{text.title[1]}</span></h2>
          <p className="lp-sub">{text.sub}</p>
        </m.div>
        <div className="lp-how-grid" ref={target}>
          <ol className="lp-steps">
            {list.map((step, index) => (
              <li key={`${audience}-${index}`} className={index === active ? "on" : ""}>
                <span className="lp-step-num" aria-hidden="true">{index + 1}</span>
                <div>
                  <h3>{step.title}</h3>
                  <p>{step.body}</p>
                  <div className="lp-step-screen" aria-hidden="true"><Phone>{step.screen}</Phone></div>
                </div>
              </li>
            ))}
          </ol>
          <div className="lp-how-sticky" aria-hidden="true">
            <div className="lp-rail"><m.span style={{ scaleY: scrollYProgress }} /></div>
            <Phone label={audience === "business" ? "Sipho · Dlamini Car Wash" : "Thando · Creator"}>
              {/* Screens in the same frame crossfade: the old one leaves the layout immediately. */}
              <AnimatePresence mode="popLayout" initial={false}>
                <m.div key={`${audience}-${active}`} className="lp-screen"
                  initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.32, ease: easeOut }}>
                  {list[active]?.screen}
                </m.div>
              </AnimatePresence>
            </Phone>
          </div>
        </div>
      </div>
    </section>
  );
}
