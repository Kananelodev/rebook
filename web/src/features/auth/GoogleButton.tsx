import { useEffect, useRef, useState } from "react";
import { Notice } from "../../components/ui.tsx";

interface ButtonOptions {
  type: "standard";
  theme: "outline";
  size: "large";
  text: "continue_with" | "signup_with";
  shape: "pill";
  logo_alignment: "left";
  width: number;
}

interface GoogleIdentity {
  initialize(options: { client_id: string; callback: (result: { credential: string }) => void }): void;
  renderButton(element: HTMLElement, options: ButtonOptions): void;
}

function identityApi() {
  return (window as Window & { google?: { accounts: { id: GoogleIdentity } } }).google?.accounts.id;
}

let loading: Promise<GoogleIdentity> | undefined;
function loadGoogle() {
  const ready = identityApi();
  if (ready) return Promise.resolve(ready);
  loading ??= new Promise<GoogleIdentity>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.onload = () => {
      const api = identityApi();
      if (api) resolve(api);
      else reject(new Error("Google sign-in could not load."));
    };
    script.onerror = () => {
      loading = undefined; // allow a retry on the next mount
      reject(new Error("Google sign-in could not load."));
    };
    document.head.append(script);
  });
  return loading;
}

/** Google allows 200–400px. Round to 8px so tiny layout changes never trigger a re-render. */
const buttonWidth = (available: number) => Math.round(Math.min(400, Math.max(200, available)) / 8) * 8;

/**
 * "Continue with Google". Stays the same size from first paint:
 * - the slot reserves the button's height before Google's script arrives (no layout jump);
 * - the button is rendered at the form's width, so Google's personalised
 *   "Continue as …" version is exactly as wide as the plain one;
 * - it only re-renders when the available width really changes (e.g. rotation).
 */
export function GoogleButton({ clientId, onCredential, disabled = false, signup = false }: {
  clientId: string; onCredential: (credential: string) => void; disabled?: boolean; signup?: boolean;
}) {
  const slot = useRef<HTMLDivElement>(null);
  const callback = useRef(onCredential);
  const [failed, setFailed] = useState(false);

  useEffect(() => { callback.current = onCredential; }, [onCredential]);
  useEffect(() => {
    const element = slot.current;
    if (!element) return;
    let active = true;
    let rendered = 0;
    let api: GoogleIdentity | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const render = () => {
      const width = buttonWidth(element.clientWidth);
      if (!api || !active || width === rendered) return;
      rendered = width;
      const target = document.createElement("div");
      element.replaceChildren(target);
      api.renderButton(target, { type: "standard", theme: "outline", size: "large", text: signup ? "signup_with" : "continue_with", shape: "pill", logo_alignment: "left", width });
    };

    loadGoogle().then((google) => {
      if (!active) return;
      api = google;
      google.initialize({
        client_id: clientId,
        callback: ({ credential }) => { if (active && credential) callback.current(credential); },
      });
      render();
    }).catch(() => { if (active) setFailed(true); });

    const observer = new ResizeObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(render, 150);
    });
    observer.observe(element);
    return () => {
      active = false;
      clearTimeout(timer);
      observer.disconnect();
      element.replaceChildren();
    };
  }, [clientId, signup]);

  if (failed) return <Notice tone="warning">Google sign-in could not load. Reload to try again or use email and password.</Notice>;
  return <div ref={slot} className="gsi-slot" aria-disabled={disabled || undefined} />;
}
