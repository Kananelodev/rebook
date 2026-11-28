import { AnimatePresence, LazyMotion, domAnimation, m, MotionConfig } from "motion/react";
import type { ReactNode } from "react";
import "../../styles/landing.css";
import { useAudience, type Audience } from "./useAudience.ts";
import { Hero } from "./sections/Hero.tsx";
import { HowItWorks } from "./sections/HowItWorks.tsx";
import { Trust } from "./sections/Trust.tsx";
import { Matching } from "./sections/Matching.tsx";
import { Academy } from "./sections/Academy.tsx";
import { AddOns, FinalCta } from "./sections/AddOns.tsx";

/**
 * The landing page sells the marketplace first, then flows into trust, AI
 * matching, the Academy and the add-ons. One page, two audiences: businesses
 * (default) and creatives, switched in the hero or at the bottom.
 */
export function Landing() {
  const [audience, setAudience] = useAudience();
  const switchFromBottom = () => {
    setAudience(audience === "business" ? "creators" : "business");
    window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion="user">
        <div className="lp" data-audience={audience}>
          <Hero audience={audience} onAudience={setAudience} />
          <Swap audience={audience}><HowItWorks audience={audience} /></Swap>
          <Swap audience={audience}><Trust audience={audience} /></Swap>
          <Swap audience={audience}><Matching audience={audience} /></Swap>
          <Swap audience={audience}><Academy audience={audience} /></Swap>
          <Swap audience={audience}><AddOns audience={audience} /></Swap>
          <FinalCta audience={audience} onSwitch={switchFromBottom} />
        </div>
      </MotionConfig>
    </LazyMotion>
  );
}

/**
 * Below the hero, a switch is a quiet crossfade (opacity only, no movement):
 * the old section leaves the layout at once so nothing stacks or jumps.
 */
function Swap({ audience, children }: { audience: Audience; children: ReactNode }) {
  return (
    <div className="lp-swap">
      <AnimatePresence mode="popLayout" initial={false}>
        <m.div key={audience} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.24 }}>
          {children}
        </m.div>
      </AnimatePresence>
    </div>
  );
}
