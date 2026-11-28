import { Link } from "react-router";
import { useAuth } from "../../lib/auth.tsx";
import { photoFill, Sparkle, Stage } from "../../components/brand.tsx";

export function Landing() {
  const { me } = useAuth();
  const start = me ? "/app" : "/signup";
  return (
    <>
      <section className="hero-poster" aria-labelledby="hero-title">
        <div className="container" style={{ position: "relative", paddingTop: 40 }}>
          <h1 id="hero-title" aria-label="Create freely">
            <span aria-hidden="true">CREATE</span><br />
            <span className="outline" aria-hidden="true" data-text="FREELY">FREELY</span>
          </h1>
          <Sparkle className="spark-hero" size={54} color="var(--white)" style={{ position: "absolute", right: 24, top: 24 }} />
        </div>
        <div className="container" style={{ paddingTop: 40 }}>
          <div style={{ maxWidth: 580 }}>
            <p className="serif tagline">Lose your account. Keep your career.</p>
            <p className="lede" style={{ marginTop: 16 }}>
              Rebook is the digital home for creatives. Keep your originals safe and fingerprinted, publish a profile no
              algorithm can take away, plan projects with AI, get booked by local businesses and keep a record of every rand you earn.
            </p>
            <div className="row" style={{ marginTop: 28 }}>
              <Link to={start} className="btn btn-primary">{me ? "Go to my workspace" : "Start free"}</Link>
              <Link to="/creators" className="btn btn-outline-light">I need a creator</Link>
            </div>
          </div>
          <div className="folio meta">
            <span>Create / Protect / Connect / Earn</span>
            <span>Free to start</span>
            <span>Made for South African creatives</span>
          </div>
        </div>
        <div className="hero-cutout" aria-hidden="true" style={photoFill("hero")} />
        <span className="vertical-label meta hide-sm" aria-hidden="true">rebook · vault · studio · connect</span>
      </section>

      <section className="section dotted" aria-labelledby="myths-title">
        <div className="container" style={{ display: "flex", gap: 56, alignItems: "center", flexWrap: "wrap" }}>
          <div style={{ flex: "1 1 380px", position: "relative" }}>
            <Stage photo="myths" height={460} spark={null} />
            <p className="bubble bubble-ink" style={{ position: "absolute", right: 0, top: 24, fontSize: 18, maxWidth: 250, padding: "16px 20px" }}>
              you need 100k followers to get paid. <span className="serif">again?</span>
            </p>
          </div>
          <div style={{ flex: "1 1 440px" }}>
            <h2 id="myths-title" className="display" aria-label="Creator myths debunked">
              <span aria-hidden="true">Creator<br />myths<br /><span className="outline outline-ink">debunked</span></span>
            </h2>
            <ol className="myths">
              <li><span className="n" aria-hidden="true">01</span><p><strong>"Big following first."</strong> The bakery down the road will pay for ten good photos this week.</p></li>
              <li><span className="n" aria-hidden="true">02</span><p><strong>"Your account is your business."</strong> One ban and it's gone. Your Vault and earnings record stay with you.</p></li>
              <li><span className="n" aria-hidden="true">03</span><p><strong>"Cash jobs leave no trace."</strong> Every approved booking lands in an earnings record you can export.</p></li>
            </ol>
          </div>
        </div>
      </section>

      <section className="section" aria-labelledby="tools-title">
        <div className="container">
          <div className="row-between" style={{ alignItems: "flex-end" }}>
            <h2 id="tools-title" className="display-mixed">One home.<br /><span className="serif" style={{ color: "var(--wine)" }}>every tool you need.</span></h2>
            <div className="row" style={{ gap: 10 }} aria-hidden="true">
              {["var(--fog)", "var(--linen)", "var(--sky)", "var(--wine)", "var(--ink)"].map((c) => (
                <span key={c} style={{ width: 30, height: 30, borderRadius: "50%", background: c, border: c === "var(--linen)" ? "1px solid var(--linen-line)" : undefined }} />
              ))}
            </div>
          </div>
          <div className="bento">
            <article className="tile-ink">
              <span className="tag" style={{ color: "var(--sky)" }}>Vault</span>
              <div><h3>Protect your work</h3><p className="muted">Each upload gets a dated SHA-256 fingerprint, so you can show it hasn't changed. Export everything, any time.</p></div>
            </article>
            <article aria-label="Your work, not your follower count" style={{ ...photoFill("studio"), justifyContent: "flex-end" }}>
              <p className="bubble bubble-sky" style={{ fontSize: 16 }}>your work, <span className="serif">not your follower count</span></p>
            </article>
            <article className="tile-sky">
              <span className="tag">Studio AI</span>
              <div><h3>Plan any project</h3><p>Describe your idea, budget and kit. Get a shoot plan, a schedule and captions for each platform. You edit and approve every word.</p></div>
            </article>
            <article className="tile-wine">
              <span className="tag" style={{ color: "var(--wine-tint)" }}>Connect</span>
              <div><h3>Get booked locally</h3><p>Businesses book a service straight from your profile. Payment is secured before you start and released when they approve (simulated for now).</p></div>
            </article>
            <article className="tile-linen">
              <span className="tag" style={{ color: "var(--wine)" }}>Creator Hub</span>
              <div><h3>A profile you own</h3><p>Portfolio, services and prices on one link that no algorithm can take away.</p></div>
            </article>
            <article style={{ background: "var(--white)", border: "1.5px solid var(--ink)" }}>
              <span className="tag" style={{ color: "var(--blue)" }}>Earnings</span>
              <div>
                <p className="poster" style={{ fontSize: 56, margin: 0, textTransform: "none" }}>R3 860</p>
                <p>Every approved job on record, ready to export. <span className="meta muted">Sample figure</span></p>
              </div>
            </article>
          </div>
        </div>
      </section>

      <section className="section on-dark" style={{ background: "var(--ink)", color: "var(--white)", position: "relative", overflow: "hidden" }} aria-labelledby="steps-title">
        <div className="container">
          <h2 id="steps-title" className="display" aria-label="Four steps"><span aria-hidden="true">Four <span className="outline">steps</span></span></h2>
          <ol className="steps">
            <li><p className="num">01</p><h3>Upload to Vault</h3><p>Your work gets a fingerprint and a date.</p></li>
            <li><p className="num">02</p><h3>Build your Hub</h3><p>Show your best work and set your prices.</p></li>
            <li><p className="num">03</p><h3>Get booked</h3><p>A local business books you from your profile.</p></li>
            <li><p className="num">04</p><h3>Get paid, on record</h3><p>Released when they approve, logged in Earnings. Payments are simulated in this early version.</p></li>
          </ol>
        </div>
        <Sparkle size={120} color="var(--wine)" style={{ position: "absolute", right: "6%", top: 70 }} />
      </section>

      <section className="section" style={{ background: "var(--linen)" }} aria-labelledby="biz-title">
        <div className="container" style={{ display: "flex", gap: 48, alignItems: "center", flexWrap: "wrap" }}>
          <div style={{ flex: "1 1 460px" }}>
            <h2 id="biz-title" className="display-mixed" style={{ fontSize: "clamp(36px, 4.2vw, 58px)" }}>
              Content for your shop, from creators <span className="serif" style={{ color: "var(--wine)" }}>down the street.</span>
            </h2>
            <p style={{ marginTop: 18, fontSize: 18, lineHeight: 1.55, maxWidth: 520 }}>
              Find a creator, book a service from their profile with the price, scope and usage rights on record, and approve the work before payment is released. Payments are simulated in this early version.
            </p>
            <div className="row" style={{ marginTop: 24 }}>
              <Link to="/creators" className="btn" style={{ background: "var(--wine)", color: "var(--white)" }}>Find a creator</Link>
              <Link to="/signup?type=business" className="btn btn-secondary">Join as a business</Link>
            </div>
          </div>
          <div className="chat" style={{ flex: "1 1 360px" }} aria-label="How a booking moves (sample)">
            <span className="meta muted" style={{ alignSelf: "flex-end" }}>Sample booking</span>
            <p className="bubble bubble-paper" style={{ alignSelf: "flex-start" }}>Small business photo shoot · R500 · due Friday</p>
            <p className="bubble bubble-ink bubble-right" style={{ alignSelf: "flex-end" }}>Thando accepted. Payment secured until you approve.</p>
            <p className="bubble bubble-sky" style={{ alignSelf: "flex-start" }}>Photos delivered. Approved. <span className="serif">that was easy.</span></p>
          </div>
        </div>
      </section>

      <section className="section" style={{ background: "var(--blue)", color: "var(--white)", textAlign: "center", position: "relative", overflow: "hidden" }} aria-labelledby="join-title">
        <div className="container">
          <p className="meta">Free to start</p>
          <h2 id="join-title" className="poster poster-light" style={{ fontSize: "clamp(60px, 11vw, 168px)", lineHeight: 0.86, marginTop: 16 }} aria-label="Rebook">
            <span aria-hidden="true">RE<span className="outline" style={{ WebkitTextStrokeWidth: 3 }}>BOOK</span></span>
          </h2>
          <p className="serif" style={{ fontSize: "clamp(26px, 3vw, 40px)", marginTop: 18 }}>your creative legacy starts here.</p>
          <Link to={start} className="btn btn-light" style={{ marginTop: 30, padding: "0 32px" }}>{me ? "Go to my workspace" : "Create my free account"}</Link>
        </div>
        <Sparkle size={44} color="var(--white)" style={{ position: "absolute", left: "10%", top: 60 }} />
        <Sparkle size={30} color="var(--sky)" style={{ position: "absolute", right: "12%", bottom: 70 }} />
      </section>
    </>
  );
}
