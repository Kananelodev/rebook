import { useEffect, useRef, useState } from "react";
import { Notice } from "../../components/ui.tsx";

interface GoogleIdentity {
  initialize(options: { client_id: string; callback: (result: { credential: string }) => void }): void;
  renderButton(element: HTMLElement, options: { theme: "outline"; size: "large"; text: "continue_with" | "signup_with"; shape?: "pill"; width?: number }): void;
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
    script.onerror = () => reject(new Error("Google sign-in could not load."));
    document.head.append(script);
  });
  return loading;
}

export function GoogleButton({ clientId, onCredential, signup = false }: { clientId: string; onCredential: (credential: string) => void; signup?: boolean }) {
  const button = useRef<HTMLDivElement>(null);
  const callback = useRef(onCredential);
  const [failed, setFailed] = useState(false);

  useEffect(() => { callback.current = onCredential; }, [onCredential]);
  useEffect(() => {
    const element = button.current;
    if (!element) return;
    let active = true;
    loadGoogle().then((google) => {
      if (!active) return;
      google.initialize({
        client_id: clientId,
        callback: ({ credential }) => { if (active && credential) callback.current(credential); },
      });
      const width = Math.min(400, Math.floor(element.clientWidth));
      google.renderButton(element, {
        theme: "outline", size: "large", text: signup ? "signup_with" : "continue_with",
        ...(signup ? { shape: "pill", width } : {}),
      });
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; element.replaceChildren(); };
  }, [clientId, signup]);

  return failed
    ? <Notice tone="warning">Google sign-in could not load. Reload to try again or use email and password.</Notice>
    : <div ref={button} className={signup ? "signup-google-button" : undefined} />;
}
