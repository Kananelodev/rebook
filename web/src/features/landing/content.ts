import type { Audience } from "./useAudience.ts";

/**
 * All landing copy, per audience, in one place. Claims follow PRODUCT.md:
 * people are checked by a Rebook admin (not an automated ID check), payments
 * are simulated in this version, and demo people and figures are samples.
 */
export const copy = {
  business: {
    toggle: "Hire a creator",
    hero: {
      solid: "HIRE LOCAL", outline: "CREATORS", label: "Hire local creators",
      tagline: "verified people, protected payments.",
      lede: "Photographers, videographers and producers from your area, with their work, reviews and prices on show. " +
        "Book a service or post a job; your payment is held until you approve the work.",
      primary: { label: "Find a creator", to: "/creators" },
      secondary: { label: "Post a job", to: "/signup?type=business&next=%2Fapp%2Fjobs%2Fnew" },
    },
    how: {
      title: ["How hiring", "works"],
      sub: "Four steps from \"we need photos\" to work you've approved.",
    },
    trust: {
      title: ["Everyone here", "is checked"],
      sub: "Before a creator can sell a service or apply for your job, a Rebook admin checks their ID and a selfie. Businesses are checked against their CIPC registration.",
      points: [
        ["ID verified", "SA ID number and photos reviewed by a person on our team; documents deleted after the decision."],
        ["Business verified", "Registered name and CIPC number checked before a business can post jobs."],
        ["Real reviews", "Only a client who booked and approved the work can review it."],
        ["Report button", "Anyone can flag a fake profile or copied work; an admin follows up."],
      ],
    },
    matching: {
      title: ["Not sure who", "you need?"],
      sub: "Describe the job in your own words. Rebook AI suggests verified creators who fit, and tells you why. You decide who to invite.",
      cta: { label: "Find a creator with AI", to: "/signup?type=business&next=%2Fapp%2Fmatch" },
    },
    academy: {
      title: ["Talent, trained", "by working pros"],
      sub: "Rebook Academy is free. Experienced creators teach; newcomers pass a practical task marked by the instructor. " +
        "The badge shows on their profile, so you can hire new talent with confidence.",
      cta: { label: "See the courses", to: "/academy" },
    },
    addons: {
      title: ["Everything around", "the booking"],
    },
    final: { title: "Hire your first creator", cta: { label: "Find a creator", to: "/creators" }, alt: { label: "Join as a business", to: "/signup?type=business" } },
    cross: { text: "Are you a creative?", action: "Get hired on Rebook" },
  },
  creators: {
    toggle: "Get hired",
    hero: {
      solid: "GET", outline: "HIRED", label: "Get hired",
      tagline: "local businesses are looking for you.",
      lede: "Show your work, set your prices and get booked by shops, salons and brands near you. " +
        "Payment is secured before you start and released when they approve.",
      primary: { label: "Join free", to: "/signup" },
      secondary: { label: "I'm just starting out", to: "/signup?type=learner" },
    },
    how: {
      title: ["How getting", "booked works"],
      sub: "From an invitation to money on record, in four steps.",
    },
    trust: {
      title: ["Get verified,", "get seen first"],
      sub: "Verify your ID once. Your badge shows on your profile, your job applications and in search, where verified creators are shown first.",
      points: [
        ["Shown first", "The directory puts verified creators ahead of everyone else."],
        ["Apply for jobs", "Only ID-verified creators can apply for business jobs."],
        ["Know who's booking", "You see whether a client or business is verified before you accept."],
        ["Your documents, deleted", "ID photos are deleted as soon as an admin decides. Only the outcome is kept."],
      ],
    },
    matching: {
      title: ["The work", "comes to you"],
      sub: "When a business describes a job, Rebook AI suggests verified creators who fit, with the reasons. If that's you, they can invite you to apply.",
      cta: { label: "Build your profile", to: "/signup" },
    },
    academy: {
      title: ["New? Start", "here"],
      sub: "Free courses from creators who do this for a living. Finish the lessons, submit a practical task and get real feedback. " +
        "Pass, and the badge goes on your profile where businesses see it.",
      cta: { label: "Start a free course", to: "/academy" },
    },
    addons: {
      title: ["A home for", "your career"],
    },
    final: { title: "Create your free account", cta: { label: "Join free", to: "/signup" }, alt: { label: "Browse free courses", to: "/academy" } },
    cross: { text: "Need a creator for your business?", action: "Hire on Rebook" },
  },
} satisfies Record<Audience, unknown>;

export type Copy = (typeof copy)[Audience];
