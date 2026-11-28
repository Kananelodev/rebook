import { demoAvatarUrl } from "../domains/accounts/demo-avatars.ts";
import { HttpError, readJson } from "../http.mjs";

export const sessionCookieName = "rb_session";

function cookie(config, token, expiresAt) {
  const maxAge = token ? Math.max(0, Math.floor((expiresAt - Date.now()) / 1000)) : 0;
  return `${sessionCookieName}=${token ?? ""}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}` +
    (config.production ? "; Secure" : "");
}

/** Fixed-window limiter for sign-in attempts (per IP and per email). In memory, per process. */
function createLimiter({ max = 10, windowMs = 15 * 60 * 1000 } = {}) {
  const hits = new Map();
  return (key) => {
    const now = Date.now();
    const entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      hits.set(key, { count: 1, resetAt: now + windowMs });
      if (hits.size > 10_000) for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
      return;
    }
    entry.count += 1;
    if (entry.count > max) throw new HttpError("RATE_LIMITED", "Too many attempts. Wait a few minutes and try again.", 429);
  };
}

/** The signed-in user as the web app sees them. */
export function describeMe(actor, hub) {
  return {
    userId: actor.userId,
    displayName: actor.displayName,
    avatarUrl: demoAvatarUrl(actor.userId),
    roles: actor.roles,
    memberships: actor.memberships,
    ...(actor.roles.includes("creator") ? { creatorHandle: hub.handleFor(actor.userId) ?? null } : {}),
  };
}

export function authRoutes(router, { accounts, config, hub }) {
  const limit = createLimiter();
  const withSession = (status, session) => [status, describeMe(session.actor, hub), {
    "set-cookie": cookie(config, session.token, session.expiresAt),
  }];

  router.post("/api/auth/signup", async (ctx) => {
    const body = await readJson(ctx.request, 8 * 1024);
    limit(`signup:${ctx.ip}`);
    return withSession(201, accounts.signUp(body));
  });

  router.post("/api/auth/signin", async (ctx) => {
    const body = await readJson(ctx.request, 8 * 1024);
    limit(`signin:${ctx.ip}`);
    limit(`signin:${String(body.email ?? "").toLowerCase()}`);
    return withSession(200, accounts.signIn(body.email, body.password));
  });

  router.get("/api/auth/demo-profiles", () => [200, accounts.listDemoProfiles().map((profile) => ({ ...profile, avatarUrl: demoAvatarUrl(profile.userId) }))]);

  router.post("/api/auth/demo", async (ctx) => {
    const body = await readJson(ctx.request, 1024);
    return withSession(200, accounts.signInDemo(body.userId));
  });

  router.post("/api/auth/signout", (ctx) => {
    accounts.signOut(ctx.token);
    return [204, undefined, { "set-cookie": cookie(config) }];
  });

  router.get("/api/auth/me", (ctx) => [200, describeMe(ctx.actor(), hub)]);
}
