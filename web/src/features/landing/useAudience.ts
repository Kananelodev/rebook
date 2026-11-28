import { useCallback, useEffect } from "react";
import { useSearchParams } from "react-router";

export type Audience = "business" | "creators";

const storageKey = "rebook.audience";
const isAudience = (value: unknown): value is Audience => value === "business" || value === "creators";

function stored(): Audience | undefined {
  try {
    const value = localStorage.getItem(storageKey);
    return isAudience(value) ? value : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Which version of the landing page to show: `?for=` wins (shareable links),
 * then the visitor's last choice, then businesses (the marketplace's paying side).
 */
export function useAudience(): [Audience, (next: Audience) => void] {
  const [params, setParams] = useSearchParams();
  const fromUrl = params.get("for");
  const audience: Audience = isAudience(fromUrl) ? fromUrl : stored() ?? "business";

  useEffect(() => {
    if (!isAudience(fromUrl)) return;
    try {
      localStorage.setItem(storageKey, fromUrl);
    } catch {
      // private mode: the URL still carries the choice
    }
  }, [fromUrl]);

  const setAudience = useCallback((next: Audience) => {
    const updated = new URLSearchParams(params);
    updated.set("for", next);
    setParams(updated, { replace: true, preventScrollReset: true });
  }, [params, setParams]);

  return [audience, setAudience];
}
