import { useRef, useState } from "react";
import { m, useInView } from "motion/react";
import { Link } from "react-router";
import { GradCapIcon } from "../../../components/icons.tsx";
import { Sparkle } from "../../../components/brand.tsx";
import { copy } from "../content.ts";
import { easeOut, reveal, stamp, stampSpring } from "../motion.ts";
import type { Audience } from "../useAudience.ts";

const lessons = ["Find your light", "Clean backgrounds for next to nothing", "Steady, sharp, straight", "Edit and deliver like a pro"];

/**
 * Cause → effect, so this one is a sequence: each lesson ticks (a check draws
 * after its box), then the badge stamps onto the profile, then a job invite
 * arrives. Each step starts just before the last ends, so it reads as one gesture.
 */
function AcademyDemo() {
  const box = useRef<HTMLDivElement>(null);
  const inView = useInView(box, { once: true, amount: 0.5 });
  const state = inView ? "show" : "hidden";
  const tick = (index: number) => 0.2 + index * 0.32;
  const badgeAt = tick(lessons.length) + 0.05;
  return (
    <div ref={box} className="lp-academy-demo" aria-hidden="true">
      <div className="lp-panel">
        <span className="caption">PRODUCT PHOTOS WITH YOUR PHONE · BY THANDO</span>
        <ol className="lp-lessons">
          {lessons.map((lesson, index) => (
            <li key={lesson}>
              <svg viewBox="0 0 24 24" width="22" height="22">
                <m.rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" strokeWidth="2"
                  initial={false} animate={state} variants={{ hidden: { opacity: 0.35 }, show: { opacity: 1, transition: { delay: tick(index) - 0.1, duration: 0.2 } } }} />
                <m.path d="M7.5 12.5l3 3 6-6.5" fill="none" stroke="var(--wine)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"
                  initial={false} animate={state}
                  variants={{ hidden: { pathLength: 0 }, show: { pathLength: 1, transition: { delay: tick(index), duration: 0.28, ease: easeOut } } }} />
              </svg>
              <span>{lesson}</span>
            </li>
          ))}
        </ol>
      </div>
      <div className="lp-academy-profile">
        <span className="strong">Sizwe Ndlovu</span>
        <span className="small muted">Photographer · Gauteng</span>
        <m.span className="lp-stamp academy-badge" initial={false} animate={state} variants={stamp} transition={{ ...stampSpring, delay: badgeAt }}>
          <GradCapIcon width={18} height={18} /><span><span className="strong">Product photos with your phone</span><br /><span className="small">Passed · taught by Thando</span></span>
        </m.span>
      </div>
      <m.div className="lp-invite-toast" initial={false} animate={state}
        variants={{ hidden: { opacity: 0, y: 14 }, show: { opacity: 1, y: 0, transition: { delay: badgeAt + 0.45, duration: 0.4, ease: easeOut } } }}>
        <Sparkle size={16} color="var(--sky)" />Dlamini Car Wash invited Sizwe to apply
      </m.div>
      <span className="meta lp-sample">Sample learner</span>
    </div>
  );
}

export function Academy({ audience }: { audience: Audience }) {
  const text = copy[audience].academy;
  const [replay, setReplay] = useState(0);
  return (
    <section className="section lp-academy" aria-labelledby="academy-title">
      <div className="container lp-split lp-split-flip">
        <m.div {...reveal}>
          <span className="lp-ai-tag ink"><GradCapIcon width={14} height={14} /> Rebook Academy · free</span>
          <h2 id="academy-title" className="display">{text.title[0]} <span className="outline outline-ink">{text.title[1]}</span></h2>
          <p className="lp-sub">{text.sub}</p>
          <div className="row lp-ctas">
            <Link to={text.cta.to} className="btn btn-primary">{text.cta.label}</Link>
            <button type="button" className="btn btn-ghost" onClick={() => setReplay(replay + 1)}>Replay</button>
          </div>
        </m.div>
        <AcademyDemo key={replay} />
      </div>
      <p className="sr-only">Example: a learner completes four lessons, earns a course badge on their profile, and is invited to apply for a job.</p>
    </section>
  );
}
