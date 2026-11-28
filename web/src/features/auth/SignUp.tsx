import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { api, errorMessage } from "../../lib/api.ts";
import { useAuth } from "../../lib/auth.tsx";
import type { Me } from "../../lib/types.ts";
import { Button, Field, Notice } from "../../components/ui.tsx";
import { safeNext } from "./SignIn.tsx";

type AccountType = "creator" | "business" | "client";

const types: { value: AccountType; title: string; body: string }[] = [
  { value: "creator", title: "Creator", body: "Protect your work, publish a profile and get booked." },
  { value: "business", title: "Business", body: "Brief and book creators for your business." },
  { value: "client", title: "Individual", body: "Book a creator for yourself or an event." },
];

export function SignUp() {
  const { me, setMe } = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const initial = params.get("type");
  const [accountType, setAccountType] = useState<AccountType>(
    initial === "business" || initial === "client" ? initial : "creator");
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
    setBusy(true);
    setError("");
    try {
      setMe(await api<Me>("/auth/signup", { method: "POST", json: { ...form, accountType } }));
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
          <Field label="Your name">
            <input className="input" autoComplete="name" value={form.displayName} onChange={set("displayName")} maxLength={80} required />
          </Field>
          {accountType === "business" && (
            <Field label="Business name">
              <input className="input" autoComplete="organization" value={form.businessName} onChange={set("businessName")} maxLength={120} required />
            </Field>
          )}
          <Field label="Email">
            <input className="input" type="email" autoComplete="email" value={form.email} onChange={set("email")} required />
          </Field>
          <Field label="Password" hint="At least 8 characters.">
            <input className="input" type="password" autoComplete="new-password" value={form.password} onChange={set("password")} minLength={8} required />
          </Field>
          <Button type="submit" variant="primary" loading={busy} block>Create account</Button>
          <p className="small muted" style={{ textAlign: "center" }}>Already have an account? <Link to="/signin">Sign in</Link></p>
        </div>
      </form>
    </div>
  );
}

function accountTypeHome(me: Me): string {
  return me.roles.includes("creator") ? "/app/hub" : "/app";
}
