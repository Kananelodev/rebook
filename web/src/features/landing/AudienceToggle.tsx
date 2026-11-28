import { m } from "motion/react";
import { copy } from "./content.ts";
import type { Audience } from "./useAudience.ts";

const order: Audience[] = ["business", "creators"];

/** "Hire a creator / Get hired": the ink indicator slides under the active side. */
export function AudienceToggle({ audience, onChange }: { audience: Audience; onChange: (next: Audience) => void }) {
  return (
    <div className="lp-toggle" role="radiogroup" aria-label="Show Rebook for">
      <m.span className="lp-toggle-indicator" aria-hidden="true" initial={false}
        animate={{ x: audience === "business" ? "0%" : "100%" }} transition={{ type: "spring", duration: 0.4, bounce: 0.15 }} />
      {order.map((value) => (
        <button key={value} type="button" role="radio" aria-checked={audience === value}
          className={audience === value ? "on" : ""} onClick={() => onChange(value)}>
          {copy[value].toggle}
        </button>
      ))}
    </div>
  );
}
