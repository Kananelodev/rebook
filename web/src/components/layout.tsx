import { Suspense, type ComponentType, type ReactNode, type SVGProps } from "react";
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from "react-router";
import { canBook, isAdmin, isCreator, isManager, useAuth } from "../lib/auth.tsx";
import type { Me } from "../lib/types.ts";
import { Avatar } from "./Avatar.tsx";
import {
  AlertIcon, BookIcon, BriefcaseIcon, CheckCircleIcon, ClipboardIcon, GradCapIcon, HomeIcon, LogOutIcon, SearchIcon, ShieldIcon, SparklesIcon, UserIcon, WalletIcon,
} from "./icons.tsx";
import { PageLoader } from "./ui.tsx";
import { Wordmark } from "./brand.tsx";

export function PublicLayout() {
  const { me } = useAuth();
  const { pathname } = useLocation();
  const onPoster = pathname === "/";
  return (
    <>
      <header className={`public-header${onPoster ? " on-blue" : ""}`}>
        <div className="container">
          <Wordmark />
          <nav className="public-nav" aria-label="Main">
            <NavLink to="/creators" className="link hide-sm">Find creators</NavLink>
            <NavLink to="/academy" className="link hide-sm">Academy</NavLink>
            {me ? (
              <Link to="/app" className={`btn btn-sm ${onPoster ? "btn-light" : "btn-primary"}`}>My workspace</Link>
            ) : (
              <>
                <Link to="/signin" className="link">Sign in</Link>
                <Link to="/signup" className={`btn btn-sm ${onPoster ? "btn-light" : "btn-primary"}`}>Join free</Link>
              </>
            )}
          </nav>
        </div>
      </header>
      <main>
        <Suspense fallback={<PageLoader />}><Outlet /></Suspense>
      </main>
      <footer className={`public-footer${onPoster ? " flush" : ""}`}>
        <div className="container row-between">
          <Wordmark light size={22} />
          <nav className="row" aria-label="Footer" style={{ gap: 20 }}>
            <Link to="/creators">Find creators</Link>
            <Link to="/academy">Academy</Link>
            <Link to="/?for=business">For businesses</Link>
            <Link to="/?for=creators">For creators</Link>
            <Link to="/signup">Join free</Link>
            <Link to="/signin">Sign in</Link>
            <Link to="/terms">Terms and Conditions</Link>
          </nav>
          <span className="meta">Payments are simulated · Team FORGE · 2026</span>
        </div>
      </footer>
    </>
  );
}

interface NavItem { to: string; label: string; icon: ComponentType<SVGProps<SVGSVGElement>>; tab?: boolean; end?: boolean }

/** Navigation by role. Up to 4 bottom tabs on mobile; everything in the desktop sidebar. */
export function navFor(me: Me): NavItem[] {
  if (isAdmin(me)) {
    return [
      { to: "/app", label: "Home", icon: HomeIcon, tab: true, end: true },
      { to: "/app/admin/verifications", label: "Verifications", icon: CheckCircleIcon, tab: true },
      { to: "/app/admin/reports", label: "Reports", icon: AlertIcon, tab: true },
      { to: "/app/admin/courses", label: "Courses", icon: GradCapIcon, tab: true },
    ];
  }
  const verify: NavItem = { to: "/app/verify", label: "Verification", icon: CheckCircleIcon };
  if (isCreator(me)) {
    return [
      { to: "/app", label: "Home", icon: HomeIcon, tab: true, end: true },
      { to: "/app/jobs", label: "Jobs", icon: SearchIcon, tab: true },
      { to: "/app/bookings", label: "Bookings", icon: BriefcaseIcon, tab: true },
      { to: "/app/hub", label: "Creator Hub", icon: UserIcon },
      { to: "/app/vault", label: "Vault", icon: ShieldIcon },
      { to: "/app/academy", label: "Academy", icon: GradCapIcon, tab: me.roles.includes("learner") && !me.creatorHandle },
      { to: "/app/teach", label: "Teach", icon: BookIcon },
      { to: "/app/studio", label: "Studio AI", icon: SparklesIcon },
      // New learners (no Hub yet) get Academy as a tab instead of Earnings.
      { to: "/app/earnings", label: "Earnings", icon: WalletIcon, tab: !(me.roles.includes("learner") && !me.creatorHandle) },
      verify,
    ];
  }
  if (canBook(me)) {
    return [
      { to: "/app", label: "Home", icon: HomeIcon, tab: true, end: true },
      { to: "/creators", label: "Find creators", icon: SearchIcon, tab: true },
      { to: "/app/match", label: "Match with AI", icon: SparklesIcon },
      ...(isManager(me) ? [{ to: "/app/jobs", label: "Jobs", icon: ClipboardIcon, tab: true }] : []),
      { to: "/app/bookings", label: "Bookings", icon: BriefcaseIcon, tab: true },
      ...(isManager(me) ? [{ to: "/app/studio", label: "Briefs", icon: SparklesIcon }] : []),
      { to: "/app/payments", label: "Payments", icon: WalletIcon, tab: !isManager(me) },
      verify,
    ];
  }
  return [{ to: "/app", label: "Home", icon: HomeIcon, tab: true, end: true }];
}

export function AppShell() {
  const { me, signOut } = useAuth();
  const navigate = useNavigate();
  if (!me) return null;
  const items = navFor(me);
  const leave = async () => {
    await signOut();
    navigate("/");
  };
  const org = me.memberships[0]?.businessName;
  return (
    <div className="app">
      <aside className="sidebar on-dark" aria-label="Workspace">
        <Wordmark to="/app" light />
        {items.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} className="nav"><Icon />{label}</NavLink>
        ))}
        <div className="spacer" />
        <button type="button" className="btn btn-ghost" onClick={leave}><LogOutIcon />Sign out</button>
      </aside>
      <div>
        <header className="app-top">
          <Wordmark to="/app" />
          <span className="row" style={{ marginLeft: "auto", gap: 10 }}>
            <span className="small who">
              <span className="strong">{me.displayName}</span>
              {org && <span className="subtle">{org}</span>}
            </span>
            <Avatar name={me.displayName} src={me.avatarUrl} small />
            <button type="button" className="icon-btn" onClick={leave} aria-label="Sign out" title="Sign out"><LogOutIcon /></button>
          </span>
        </header>
        <main className="app-main" id="main">
          <Suspense fallback={<PageLoader />}><Outlet /></Suspense>
        </main>
      </div>
      <nav className="bottom-tabs" aria-label="Workspace tabs">
        {items.filter((item) => item.tab).map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end}><Icon />{label}</NavLink>
        ))}
      </nav>
    </div>
  );
}

/** Redirects to sign-in (then back) when signed out. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { me, loading } = useAuth();
  const location = useLocation();
  if (loading) return <PageLoader />;
  if (!me) return <Navigate to={`/signin?next=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  if (me.requiredTermsVersion) return <Navigate to={`/terms/accept?next=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  return <>{children}</>;
}

/** Shows children only to matching users; others get a short explanation. */
export function RoleGate({ allow, children, message }: { allow: (me: Me) => boolean; children: ReactNode; message: string }) {
  const { me } = useAuth();
  if (!me || !allow(me)) {
    return (
      <div className="card">
        <h2>Not available for this account</h2>
        <p className="muted">{message}</p>
      </div>
    );
  }
  return <>{children}</>;
}
