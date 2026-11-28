import { useState } from "react";
import { initials } from "../lib/format.ts";

/** Demo portrait with initials fallback for new users or missing assets. */
export function Avatar({ name, src, small = false }: { name: string; src?: string; small?: boolean }) {
  const [failedSrc, setFailedSrc] = useState<string>();
  return (
    <span className={`avatar${small ? " avatar-sm" : ""}`} aria-hidden="true">
      {src && src !== failedSrc
        ? <img src={src} alt="" onError={() => setFailedSrc(src)} />
        : initials(name)}
    </span>
  );
}
