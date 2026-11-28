import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { api, errorMessage } from "../../lib/api.ts";
import { safeNext, useAuth } from "../../lib/auth.tsx";
import type { Me, Role } from "../../lib/types.ts";
import { Button, Field, Notice } from "../../components/ui.tsx";
import { SignUp } from "./SignUp.tsx";
import { GoogleButton } from "./GoogleButton.tsx";
import { Avatar } from "../../components/Avatar.tsx";

const roleLabel: Record<Role, string> = {
  learner: "Learner", creator: "Creator", client: "Client", manager: "Business manager", cashier: "Cashier", admin: "Rebook admin",
};

export function SignIn() {
  const { me, setMe, config } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const next = safeNext(params.get("next"));
  const [googleCredential, setGoogleCredential] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [profiles, setProfiles] = useState<{ userId: string; displayName: string; roles: Role[]; avatarUrl?: string }[]>([]);

  useEffect(() => {
    if (me) navigate(next, { replace: true });
  }, [me, navigate, next]);

  useEffect(() => {
    if (config.demoMode) api<typeof profiles>("/auth/demo-profiles").then(setProfiles).catch(() => setProfiles([]));
  }, [config.demoMode]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      setMe(await api<Me>("/auth/signin", { method: "POST", json: { email, password } }));
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  async function googleSignIn(credential: string) {
    setError("");
    try {
      const result = await api<Me | { needsAccountType: true }>("/auth/google", { method: "POST", json: { credential } });
      if ("needsAccountType" in result) setGoogleCredential(credential);
      else setMe(result);
    } catch (failure) {
      setError(errorMessage(failure));
    }
  }

  async function demo(userId: string) {
    setError("");
    try {
      setMe(await api<Me>("/auth/demo", { method: "POST", json: { userId } }));
    } catch (failure) {
      setError(errorMessage(failure));
    }
  }

  if (googleCredential) return <SignUp googleCredential={googleCredential} />;

  return (
    <div className="container" style={{ maxWidth: 480, padding: "48px 16px" }}>
      <div className="stack-lg">
        <div>
          <h1>Welcome back</h1>
          <p className="muted">Sign in to your Rebook workspace.</p>
        </div>
        <form className="card stack" onSubmit={submit} noValidate>
          {error && <Notice tone="error">{error}</Notice>}
          {config.googleClientId && <GoogleButton clientId={config.googleClientId} onCredential={googleSignIn} />}
          <Field label="Email">
            <input className="input" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </Field>
          <Field label="Password">
            <input className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </Field>
          <Button type="submit" variant="primary" loading={busy} block>Sign in</Button>
          <p className="small muted" style={{ textAlign: "center" }}>New here? <Link to={`/signup${params.get("next") ? `?next=${encodeURIComponent(next)}` : ""}`}>Create a free account</Link></p>
        </form>

        {config.demoMode && profiles.length > 0 && (
          <section className="card stack" aria-labelledby="demo-heading">
            <div>
              <h2 id="demo-heading" style={{ marginBottom: 4 }}>Demo profiles</h2>
              <p className="small muted">Fictional people and businesses for rehearsals. Turn off with <code>DEMO_MODE=0</code>.</p>
            </div>
            <ul className="list">
              {profiles.map((profile) => (
                <li key={profile.userId} className="row-between">
                  <span className="row">
                    <Avatar name={profile.displayName} src={profile.avatarUrl} small />
                    <span>
                      <span className="strong">{profile.displayName}</span><br />
                      <span className="small muted">{profile.roles.map((role) => roleLabel[role]).join(", ")}</span>
                    </span>
                  </span>
                  <Button size="sm" onClick={() => demo(profile.userId)}>Continue</Button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
