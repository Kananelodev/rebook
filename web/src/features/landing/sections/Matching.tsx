import { useEffect, useRef, useState } from "react";
import { AnimatePresence, m, useInView, useReducedMotion } from "motion/react";
import { Link } from "react-router";
import { Sparkle } from "../../../components/brand.tsx";
import { copy } from "../content.ts";
import { Badge, people, Stars } from "../faux.tsx";
import { easeOut, reveal } from "../motion.ts";
import type { Audience } from "../useAudience.ts";

const demo: Record<Audience, { need: string; matches: { name: string; avatar?: string; reason: string; you?: boolean }[]; after?: string }> = {
  business: {
    need: "Bright photos of our salon for Instagram and a window poster. Soweto, about R1 500.",
    matches: [
      { name: people.thando.name, avatar: people.thando.avatar, reason: "Shoots small businesses in Soweto; 5-star review for photos customers recognised. Services from R500." },
      { name: "Sizwe Ndlovu", reason: "Newer photographer who passed the Academy's product photo course. Based in Gauteng." },
    ],
  },
  creators: {
    need: "Before-and-after photos of our car wash for Facebook. Soweto, about R1 500.",
    matches: [
      { name: "You", reason: "ID verified photographer in Soweto with car wash work in your portfolio. Services within budget.", you: true },
      { name: people.thando.name, avatar: people.thando.avatar, reason: "Shoots small businesses in Soweto; 5-star review." },
    ],
    after: "Dlamini Car Wash invited you to apply",
  },
};

/**
 * The need types itself in, then the matches arrive (the effect of the cause).
 * Plays once in view; Replay restarts it. Reduced motion shows the end state.
 */
function MatchDemo({ audience }: { audience: Audience }) {
  const box = useRef<HTMLDivElement>(null);
  const inView = useInView(box, { once: true, amount: 0.5 });
  const reduced = useReducedMotion();
  const [run, setRun] = useState(0);
  const [typed, setTyped] = useState(0);
  const { need, matches, after } = demo[audience];

  useEffect(() => {
    if (!inView) return;
    if (reduced) { setTyped(need.length); return; }
    setTyped(0);
    let index = 0;
    const timer = setInterval(() => {
      index += 2;
      setTyped(Math.min(index, need.length));
      if (index >= need.length) clearInterval(timer);
    }, 24);
    return () => clearInterval(timer); // a replay or audience switch stops the old run first
  }, [inView, reduced, need, run]);

  const done = typed >= need.length;
  return (
    <div ref={box} className="lp-match" aria-hidden="true">
      <div className="lp-match-need">
        <span className="caption">{audience === "business" ? "WHAT DO YOU NEED?" : "A BUSINESS ASKS FOR"}</span>
        <p>{need.slice(0, typed)}<span className="lp-caret" data-on={!done || undefined} /></p>
      </div>
      <AnimatePresence>
        {done && (
          <m.ol key={run} className="lp-match-list" initial="hidden" animate="show" exit={{ opacity: 0, transition: { duration: 0.12 } }}
            variants={{ hidden: {}, show: { transition: { staggerChildren: 0.09, delayChildren: 0.1 } } }}>
            {matches.map((match) => (
              <m.li key={match.name} className={match.you ? "you" : ""}
                variants={{ hidden: { opacity: 0, y: 16 }, show: { opacity: 1, y: 0, transition: { duration: 0.45, ease: easeOut } } }}>
                {match.avatar ? <img className="lp-avatar" src={match.avatar} alt="" /> : <span className="lp-avatar lp-avatar-you">{match.you ? "You" : "SN"}</span>}
                <div className="stack-sm" style={{ gap: 4 }}>
                  <span className="row" style={{ gap: 8 }}><span className="strong">{match.name}</span><Badge />{!match.you && <Stars />}</span>
                  <span className="lp-reason">{match.reason}</span>
                </div>
              </m.li>
            ))}
            {after && (
              <m.li className="lp-invite-toast" variants={{ hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0, transition: { duration: 0.4, ease: easeOut, delay: 0.35 } } }}>
                <Sparkle size={16} color="var(--sky)" />{after}
              </m.li>
            )}
          </m.ol>
        )}
      </AnimatePresence>
      <span className="meta lp-sample">Sample results</span>
    </div>
  );
}

export function Matching({ audience }: { audience: Audience }) {
  const text = copy[audience].matching;
  const [key, setKey] = useState(0);
  return (
    <section className="section on-dark lp-matching" aria-labelledby="match-title">
      <div className="container lp-split">
        <m.div {...reveal}>
          <h2 id="match-title" className="display">{text.title[0]} <span className="outline">{text.title[1]}</span></h2>
          <span className="lp-ai-tag"><Sparkle size={14} color="var(--sky)" /> Rebook AI</span>
          <p className="lp-sub">{text.sub}</p>
          <div className="row lp-ctas">
            <Link to={text.cta.to} className="btn btn-light">{text.cta.label}</Link>
            <button type="button" className="btn btn-ghost lp-replay" onClick={() => setKey(key + 1)}>Replay</button>
          </div>
          <p className="small lp-fine">AI suggests; it never sets prices or books anyone. Only ID-verified creators are suggested.</p>
        </m.div>
        <MatchDemo key={`${audience}-${key}`} audience={audience} />
      </div>
      <p className="sr-only">Example: a business describes a job and gets verified creators who fit, each with a reason.</p>
    </section>
  );
}
