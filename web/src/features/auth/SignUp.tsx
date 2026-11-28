import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { api, errorMessage } from "../../lib/api.ts";
import { safeNext, useAuth } from "../../lib/auth.tsx";
import type { Me } from "../../lib/types.ts";
import { Button, Field, Notice } from "../../components/ui.tsx";
import { GoogleButton } from "./GoogleButton.tsx";

type AccountType = "creator" | "learner" | "business" | "client";

const types: { value: AccountType; title: string; body: string }[] = [
  { value: "creator", title: "Creator", body: "Protect your work, publish a profile and get booked." },
  { value: "learner", title: "Learner", body: "Just starting out? Take free courses from working creators and earn badges." },
  { value: "business", title: "Business", body: "Brief and book creators for your business." },
  { value: "client", title: "Individual", body: "Book a creator for yourself or an event." },
];

export function SignUp({ googleCredential = "" }: { googleCredential?: string }) {
  const { me, setMe, config } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const initial = params.get("type");
  const [accountType, setAccountType] = useState<AccountType>(
    initial === "business" || initial === "client" || initial === "learner" ? initial : "creator");
  const [form, setForm] = useState({ displayName: "", businessName: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const next = params.get("next");

  useEffect(() => {
    if (me) navigate(next ? safeNext(next) : accountTypeHome(me), { replace: true });
  }, [me, navigate, next]);

  const set = (key: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement>) =>
    setForm((current) => ({ ...current, [key]: event.target.value }));

  async function submit(event: FormEvent) {
    event.preventDefault();
    await createAccount(googleCredential);
  }

  async function createAccount(credential: string) {
    setBusy(true);
    setError("");
    try {
      const session = credential
        ? await api<Me>("/auth/google", { method: "POST", json: { credential, accountType, businessName: form.businessName } })
        : await api<Me>("/auth/signup", { method: "POST", json: { ...form, accountType } });
      setMe(session);
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="container" style={{ maxWidth: 720, padding: "48px 16px" }}>
      <form className="stack-lg" onSubmit={submit} noValidate>
        <div>
          <h1>Create your free account</h1>
          <p className="muted">Foundational tools are free for emerging creators.</p>
        </div>
        <fieldset className="choices" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="sr-only">Account type</legend>
          {types.map((type) => (
            <label key={type.value} className="choice">
              <input type="radio" name="accountType" value={type.value} checked={accountType === type.value}
                onChange={() => setAccountType(type.value)} />
              <span className="strong">{type.title}</span>
              <span className="small muted">{type.body}</span>
            </label>
          ))}
        </fieldset>
        <div className="card stack">
          {error && <Notice tone="error">{error}</Notice>}
          {accountType === "business" && (
            <Field label="Business name">
              <input className="input" autoComplete="organization" value={form.businessName} onChange={set("businessName")} maxLength={120} required />
            </Field>
          )}
          {!googleCredential && config.googleClientId && (
            <div className="signup-methods stack">
              <GoogleButton clientId={config.googleClientId} onCredential={createAccount} signup disabled={busy} />
              <div className="signup-divider small muted"><span>or sign up with email</span></div>
            </div>
          )}
          {!googleCredential && <Field label="Your name">
            <input className="input" autoComplete="name" value={form.displayName} onChange={set("displayName")} maxLength={80} required />
          </Field>}
          {!googleCredential && <>
          <Field label="Email">
            <input className="input" type="email" autoComplete="email" value={form.email} onChange={set("email")} required />
          </Field>
          <Field label="Password" hint="At least 8 characters.">
            <input className="input" type="password" autoComplete="new-password" value={form.password} onChange={set("password")} minLength={8} required />
          </Field>
          </>}
          <Button type="submit" variant="primary" loading={busy} block>Create account</Button>
          {!googleCredential && <p className="small muted" style={{ textAlign: "center" }}>Already have an account? <Link to="/signin">Sign in</Link></p>}
        </div>
      </form>
    </div>
  );
}

function accountTypeHome(me: Me): string {
  if (me.roles.includes("learner")) return "/app/academy";
  return me.roles.includes("creator") ? "/app/hub" : "/app";
}
