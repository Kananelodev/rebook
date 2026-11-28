import { Link } from "react-router";
import { BriefcaseIcon, FingerprintIcon, ShieldIcon, SparklesIcon, UserIcon, WalletIcon } from "../../components/icons.tsx";
import { Simulated } from "../../components/ui.tsx";
import { useAuth } from "../../lib/auth.tsx";

export function Landing() {
  const { me } = useAuth();
  return (
    <>
      <section className="hero">
        <div className="container hero-grid">
          <div>
            <span className="eyebrow">For independent creatives</span>
            <h1>Your work. Your record. Your business.</h1>
            <p className="lead">
              Keep your originals safe in a private Vault, publish a professional profile that doesn't depend on any
              social media account, and get booked by local businesses with clear terms.
            </p>
            <div className="row" style={{ marginTop: 32 }}>
              {me ? <Link to="/app" className="btn btn-primary">Go to my workspace</Link>
                : <Link to="/signup" className="btn btn-primary">Create your free Creator Hub</Link>}
              <Link to="/creators" className="btn btn-secondary">Find a creator</Link>
            </div>
          </div>
          <div className="hero-card" aria-hidden="true">
            <div className="card stack">
              <div className="hub-head">
                <span className="avatar" aria-hidden="true"><img src="/assets/avatars/thando-mokoena.jpg" alt="" /></span>
                <div>
                  <h3 style={{ margin: 0 }}>Thando Mokoena</h3>
                  <p className="muted small">Photographer · Soweto</p>
                </div>
              </div>
              <div className="portfolio" style={{ gridTemplateColumns: "1fr 1fr" }}>
                <div className="ph" style={{ background: "linear-gradient(160deg,#ffb75e,#fff0c8 60%,#40544c 61%)" }} />
                <div className="ph" style={{ background: "linear-gradient(160deg,#18204a,#5c488c 60%,#1e2228 61%)" }} />
              </div>
              <div className="row-between">
                <span className="strong">Small business photo shoot</span>
                <span className="price">R 500.00</span>
              </div>
            </div>
            <div className="card record stack-sm">
              <span className="row small strong"><FingerprintIcon width={18} height={18} /> Fingerprinted in your Vault</span>
              <span className="hash">9f2c…e41a · 14 Nov 2026, 17:40</span>
            </div>
          </div>
        </div>
      </section>

      <section className="section" style={{ background: "var(--surface)", borderBlock: "1px solid var(--border)" }}>
        <div className="container stack-lg">
          <div>
            <span className="eyebrow">How it works</span>
            <h2>Build, protect and grow, in one place</h2>
          </div>
          <div className="grid-3">
            <Step n={1} icon={<ShieldIcon width={22} />} title="Protect your work">
              Upload originals to your private Vault. Each file gets a time-stamped SHA-256 fingerprint and you can export everything at any time.
            </Step>
            <Step n={2} icon={<UserIcon width={22} />} title="Publish your Creator Hub">
              Choose work from your Vault, add priced services and share one link. Your credibility comes from your work, not your follower count.
            </Step>
            <Step n={3} icon={<WalletIcon width={22} />} title="Get booked and paid">
              Businesses book with the fee, scope, usage rights and deadline on record. Payment is secured before you start.
            </Step>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container grid-2">
          <div className="card stack">
            <span className="row strong"><SparklesIcon width={22} /> For creators</span>
            <ul className="stack-sm" style={{ margin: 0, paddingLeft: 20 }}>
              <li>A private, portable archive of your originals</li>
              <li>A public profile that survives losing a social account</li>
              <li>Studio AI production plans and captions you can edit, with a template when AI is down</li>
              <li>An earnings record you can export <Simulated /></li>
            </ul>
            <Link to="/signup?type=creator" className="btn btn-primary">Join as a creator</Link>
          </div>
          <div className="card stack">
            <span className="row strong"><BriefcaseIcon width={22} /> For businesses</span>
            <ul className="stack-sm" style={{ margin: 0, paddingLeft: 20 }}>
              <li>Find local photographers, videographers and producers</li>
              <li>Draft a clear brief in minutes with Studio AI</li>
              <li>Book with terms both sides see, then approve or ask for changes</li>
              <li>See exactly what you paid <Simulated /></li>
            </ul>
            <Link to="/signup?type=business" className="btn btn-secondary">Join as a business</Link>
          </div>
        </div>
      </section>
    </>
  );
}

function Step({ n, icon, title, children }: { n: number; icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div className="stack-sm">
      <span className="step-num">{n}</span>
      <h3 className="row" style={{ gap: 8 }}>{icon}{title}</h3>
      <p className="muted">{children}</p>
    </div>
  );
}
