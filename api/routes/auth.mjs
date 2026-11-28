import { OAuth2Client } from "google-auth-library";
import { demoAvatarUrl } from "../domains/accounts/demo-avatars.ts";
import { createLimiter, HttpError, readJson } from "../http.mjs";

export const sessionCookieName = "rb_session";

function cookie(config, token, expiresAt) {
  const maxAge = token ? Math.max(0, Math.floor((expiresAt - Date.now()) / 1000)) : 0;
  return `${sessionCookieName}=${token ?? ""}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}` +
    (config.production ? "; Secure" : "");
}

/** The signed-in user as the web app sees them. */
export function describeMe(actor, hub, terms) {
  return {
    userId: actor.userId,
    requiredTermsVersion: terms.requiredFor(actor),
    displayName: actor.displayName,
    avatarUrl: demoAvatarUrl(actor.userId),
    roles: actor.roles,
    memberships: actor.memberships,
    ...(actor.roles.includes("creator") ? { creatorHandle: hub.handleFor(actor.userId) ?? null } : {}),
  };
}

export function authRoutes(router, { accounts, config, hub, terms }) {
  const limit = createLimiter();
  const google = config.googleClientId ? new OAuth2Client(config.googleClientId) : null;
  const withSession = (status, session) => [status, describeMe(session.actor, hub, terms), {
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

  router.post("/api/auth/google", async (ctx) => {
    if (!google) throw new HttpError("NOT_FOUND", "Google sign-in is unavailable.", 404);
    limit(`google:${ctx.ip}`);
    const body = await readJson(ctx.request, 16 * 1024);
    if (typeof body.credential !== "string" || !body.credential) {
      throw new HttpError("VALIDATION", "Google did not provide a sign-in credential.", 422);
    }
    let identity;
    try {
      const ticket = await google.verifyIdToken({ idToken: body.credential, audience: config.googleClientId });
      identity = ticket.getPayload();
    } catch {
      throw new HttpError("UNAUTHENTICATED", "Google sign-in could not be verified. Please try again.", 401);
    }
    if (!identity?.sub || !identity.email || !identity.email_verified) {
      throw new HttpError("UNAUTHENTICATED", "Use a Google account with a verified email.", 401);
    }
    const session = accounts.signInWithGoogle(
      { subject: identity.sub, email: identity.email, name: (identity.name?.trim() || identity.email.split("@")[0]).slice(0, 80) },
      body.accountType,
      body.businessName,
    );
    return session ? withSession(200, session) : [200, { needsAccountType: true }];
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

  router.get("/api/auth/me", (ctx) => [200, describeMe(ctx.sessionActor(), hub, terms)]);

  router.post("/api/auth/terms", async (ctx) => {
    const actor = ctx.sessionActor();
    const body = await readJson(ctx.request, 1024);
    const requiredVersion = terms.requiredFor(actor);
    if (requiredVersion && (body.agreed !== true || body.version !== requiredVersion)) {
      throw new HttpError("VALIDATION", "Agree to the current Rebook terms to continue.", 422);
    }
    if (requiredVersion) terms.accept(actor);
    return [200, describeMe(actor, hub, terms)];
  });
}
