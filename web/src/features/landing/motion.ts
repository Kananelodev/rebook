import { stagger, type Variants } from "motion/react";

/** The brand's ease-out (tokens.css --ease-out), for entrances. */
export const easeOut = [0.16, 1, 0.3, 1] as const;

/** Hero copy: the headline leads; the serif line, lede and CTAs follow in a wave whose gaps shrink. */
export const heroGroup: Variants = {
  hidden: {},
  show: { transition: { delayChildren: stagger(0.09, { ease: "easeOut" }) } },
  // Exits are simultaneous and short: the visitor has already chosen.
  exit: { opacity: 0, y: -10, transition: { duration: 0.14, ease: "easeIn" } },
};

export const heroLead: Variants = {
  hidden: { opacity: 0, y: 28, clipPath: "inset(0 0 100% 0)" },
  show: { opacity: 1, y: 0, clipPath: "inset(0 0 0% 0)", transition: { duration: 0.6, ease: easeOut } },
};

export const heroSupport: Variants = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0, transition: { duration: 0.5, ease: easeOut } },
};

/** Section heads and demos: one entrance per container, once. */
export const reveal = {
  initial: { opacity: 0, y: 24 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, amount: 0.3 },
  transition: { duration: 0.5, ease: easeOut },
} as const;

/** Badge stamp: lands slightly rotated, like a sticker pressed on. */
export const stamp = {
  hidden: { opacity: 0, scale: 1.3, rotate: -12 },
  show: { opacity: 1, scale: 1, rotate: -3 },
} as const;
export const stampSpring = { type: "spring", duration: 0.5, bounce: 0.4 } as const;
