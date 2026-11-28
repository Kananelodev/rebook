import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, ApiError } from "./api.ts";
import type { AppConfig, Me, Role } from "./types.ts";

interface AuthState {
  me: Me | null;
  config: AppConfig;
  loading: boolean;
  setMe: (me: Me | null) => void;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const [config, setConfig] = useState<AppConfig>({ demoMode: false, aiEnabled: false });
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      setMe(await api<Me>("/auth/me"));
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) setMe(null);
    }
  }, []);

  useEffect(() => {
    Promise.all([refresh(), api<AppConfig>("/config").then(setConfig).catch(() => {})])
      .finally(() => setLoading(false));
    const onSignedOut = () => setMe(null);
    window.addEventListener("rebook:signed-out", onSignedOut);
    return () => window.removeEventListener("rebook:signed-out", onSignedOut);
  }, [refresh]);

  const signOut = useCallback(async () => {
    await api("/auth/signout", { method: "POST" }).catch(() => {});
    setMe(null);
  }, []);

  const value = useMemo(() => ({ me, config, loading, setMe, refresh, signOut }), [me, config, loading, refresh, signOut]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}

export const hasRole = (me: Me | null, role: Role) => Boolean(me?.roles.includes(role));
export const isCreator = (me: Me | null) => hasRole(me, "creator");
export const canBook = (me: Me | null) => hasRole(me, "client") || Boolean(me?.memberships.some((m) => m.role === "manager"));
export const isManager = (me: Me | null) => Boolean(me?.memberships.some((m) => m.role === "manager"));
export const isAdmin = (me: Me | null) => hasRole(me, "admin");

/** Accept only local paths after sign-in. */
export function safeNext(next: string | null): string {
  return next && /^\/(?![\/\\])/.test(next) ? next : "/app";
}
