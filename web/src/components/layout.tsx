import type { ComponentType, ReactNode, SVGProps } from "react";
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from "react-router";
import { canBook, isCreator, isManager, useAuth } from "../lib/auth.tsx";
import type { Me } from "../lib/types.ts";
import { initials } from "../lib/format.ts";
import {
  BriefcaseIcon, HomeIcon, LogOutIcon, SearchIcon, ShieldIcon, SparklesIcon, UserIcon, WalletIcon,
} from "./icons.tsx";
import { PageLoader } from "./ui.tsx";

export function Brand({ to = "/" }: { to?: string }) {
  return (
    <Link to={to} className="brand" aria-label="Rebook home">
      <img src="/favicon.svg" alt="" className="brand-mark" width={28} height={28} />
      Rebook
    </Link>
  );
}

export function PublicLayout() {
  const { me } = useAuth();
  return (
    <>
      <header className="public-header">
        <div className="container">
          <Brand />
          <nav className="public-nav" aria-label="Main">
            <NavLink to="/creators" className="link hide-sm">Find creators</NavLink>
            {me ? (
              <Link to="/app" className="btn btn-primary btn-sm">My workspace</Link>
            ) : (
              <>
                <Link to="/signin" className="link">Sign in</Link>
                <Link to="/signup" className="btn btn-primary btn-sm">Join free</Link>
              </>
            )}
          </nav>
        </div>
      </header>
      <main>
        <Outlet />
      </main>
      <footer className="public-footer">
        <div className="container row-between">
          <span>© {new Date().getFullYear()} Rebook · Built for independent creatives in South Africa</span>
          <span>Payments in this MVP are simulated. No real money moves.</span>
        </div>
      </footer>
    </>
  );
}

interface NavItem { to: string; label: string; icon: ComponentType<SVGProps<SVGSVGElement>>; tab?: boolean; end?: boolean }

/** Navigation by role. Up to 4 bottom tabs on mobile; everything in the desktop sidebar. */
export function navFor(me: Me): NavItem[] {
  if (isCreator(me)) {
    return [
      { to: "/app", label: "Home", icon: HomeIcon, tab: true, end: true },
      { to: "/app/vault", label: "Vault", icon: ShieldIcon, tab: true },
      { to: "/app/hub", label: "Creator Hub", icon: UserIcon },
      { to: "/app/studio", label: "Studio AI", icon: SparklesIcon },
      { to: "/app/bookings", label: "Bookings", icon: BriefcaseIcon, tab: true },
      { to: "/app/earnings", label: "Earnings", icon: WalletIcon, tab: true },
    ];
  }
  if (canBook(me)) {
    return [
      { to: "/app", label: "Home", icon: HomeIcon, tab: true, end: true },
      { to: "/creators", label: "Find creators", icon: SearchIcon, tab: true },
      ...(isManager(me) ? [{ to: "/app/studio", label: "Briefs", icon: SparklesIcon }] : []),
      { to: "/app/bookings", label: "Bookings", icon: BriefcaseIcon, tab: true },
      { to: "/app/payments", label: "Payments", icon: WalletIcon, tab: true },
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
      <aside className="sidebar" aria-label="Workspace">
        <Brand to="/app" />
        {items.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} className="nav"><Icon />{label}</NavLink>
        ))}
        <div className="spacer" />
        <button type="button" className="btn btn-ghost" onClick={leave}><LogOutIcon />Sign out</button>
      </aside>
      <div>
        <header className="app-top">
          <Brand to="/app" />
          <span className="row" style={{ marginLeft: "auto" }}>
            <span className="small muted" style={{ textAlign: "right" }}>
              <span className="strong" style={{ color: "var(--text)" }}>{me.displayName}</span>
              {org && <><br />{org}</>}
            </span>
            <span className="avatar avatar-sm" aria-hidden="true">{initials(me.displayName)}</span>
            <button type="button" className="icon-btn" onClick={leave} aria-label="Sign out" title="Sign out"><LogOutIcon /></button>
          </span>
        </header>
        <main className="app-main" id="main">
          <Outlet />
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
