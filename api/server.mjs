import { createServer } from "node:http";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { loadConfig } from "./config.mjs";
import { openDb } from "./adapters/db.ts";
import { createDiskStore } from "./adapters/storage.ts";
import { createGeminiClient } from "./adapters/ai/gemini.ts";
import { createTerms } from "./domains/accounts/terms.mjs";
import { createAccounts } from "./domains/accounts/accounts.ts";
import { createVault } from "./domains/vault/vault.ts";
import { createHub } from "./domains/creators/hub.ts";
import { createTrust } from "./domains/trust/verification.ts";
import { createLogMessenger } from "./adapters/messaging.ts";
import { createStudio } from "./domains/studio/studio.ts";
import { createBookingStore } from "./domains/marketplace/store.ts";
import { createJobs } from "./domains/marketplace/jobs.ts";
import { createReviews } from "./domains/marketplace/reviews.ts";
import { createMatching } from "./domains/marketplace/matching.ts";
import { createAcademy } from "./domains/academy/academy.ts";
import { DemoRedemptions } from "./domains/campaigns/redemption.ts";
import { createRouter, errorStatus, HttpError, parseCookies } from "./http.mjs";
import { authRoutes, sessionCookieName } from "./routes/auth.mjs";
import { vaultRoutes } from "./routes/vault.mjs";
import { creatorReviewRoutes } from "./routes/creator-review.mjs";
import { hubRoutes } from "./routes/hub.mjs";
import { studioRoutes } from "./routes/studio.mjs";
import { bookingRoutes } from "./routes/bookings.mjs";
import { trustRoutes } from "./routes/trust.mjs";
import { jobRoutes } from "./routes/jobs.mjs";
import { academyRoutes } from "./routes/academy.mjs";

const knownErrors = new Set(["AccountError", "BookingError", "RedemptionError", "VaultError", "HubError", "StudioError", "TrustError", "JobError", "ReviewError", "MatchError", "AcademyError", "HttpError"]);

const staticTypes = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".ico": "image/x-icon", ".webp": "image/webp",
  ".woff2": "font/woff2", ".woff": "font/woff", ".json": "application/json", ".webmanifest": "application/manifest+json",
  ".txt": "text/plain; charset=utf-8",
};

const pageHeaders = {
  "content-security-policy": "default-src 'self'; script-src 'self' https://accounts.google.com/gsi/client; frame-src https://accounts.google.com/gsi/; connect-src 'self' https://accounts.google.com/gsi/; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style; " +
    "font-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
  "cross-origin-opener-policy": "same-origin-allow-popups",
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
};

const devNotice = `<!doctype html><meta charset="utf-8"><title>Rebook API</title>
<p style="font:16px system-ui;margin:2rem">The Rebook API is running. In development, open the app at
<a href="http://localhost:5173">http://localhost:5173</a> (started by <code>npm run dev</code>),
or run <code>npm run build</code> to serve the app from here.</p>`;

/** Serves the built React app from web/dist with an SPA fallback to index.html. */
async function serveWeb(webDist, path) {
  if (!existsSync(webDist)) return [200, Buffer.from(devNotice), { "content-type": "text/html; charset=utf-8" }];
  let relative = decodeURIComponent(path).replace(/^\/+/, "");
  if (!extname(relative)) relative = "index.html";
  const type = staticTypes[extname(relative)];
  const root = webDist.endsWith(sep) ? webDist : webDist + sep;
  const file = resolve(root, relative);
  if (!type || !file.startsWith(root)) return undefined;
  try {
    const cache = relative.startsWith("assets/") ? "public, max-age=31536000, immutable" : "no-cache";
    return [200, await readFile(file), { "content-type": type, "cache-control": cache, ...pageHeaders }];
  } catch {
    return undefined;
  }
}

/** Builds the app around injected adapters, so tests can use :memory: and fakes. */
export function createApp({ config = loadConfig(), db, store, ai, messenger, log = console } = {}) {
  db ??= openDb(config.dbFile);
  store ??= createDiskStore(config.uploadsDir);
  ai ??= createGeminiClient(config.ai, (message) => log.warn(message));
  const accounts = createAccounts(db, { demoMode: config.demoMode });
  const terms = createTerms(db);
  const vault = createVault(db, store);
  const trust = createTrust(db, store, messenger ?? createLogMessenger((line) => log.warn(line)), { demoMode: config.demoMode });
  const hub = createHub(db, store, vault, trust, { reviewEnabled: config.creatorReviewEnabled, hideSamples: !config.demoMode });
  const studio = createStudio(db, ai, (message) => log.warn(message));
  const bookings = createBookingStore(db);
  const jobs = createJobs(db, bookings, trust, { hideSamples: !config.demoMode });
  const reviews = createReviews(db);
  const matching = createMatching(hub, ai, (message) => log.warn(message));
  const academy = createAcademy(db, vault, trust, { hideSamples: !config.demoMode });
  // D7 campaign add-on: redemption state is in memory for now (resets on restart).
  const campaigns = { redemptions: new DemoRedemptions(), byBooking: new Map(), purchases: new Map() };
  const services = { config, db, accounts, vault, hub, studio, bookings, campaigns, ai, trust, jobs, reviews, matching, academy, terms };

  const router = createRouter();
  router.get("/api/health", () => [200, { ok: true }]);
  router.get("/api/config", () => [200, { demoMode: config.demoMode, aiEnabled: studio.aiEnabled, ...(config.creatorReviewEnabled ? { creatorReviewEnabled: true } : {}), ...(config.googleClientId ? { googleClientId: config.googleClientId } : {}) }]);
  authRoutes(router, services);
  vaultRoutes(router, services);
  hubRoutes(router, services);
  creatorReviewRoutes(router, services);
  studioRoutes(router, services);
  bookingRoutes(router, services);
  trustRoutes(router, services);
  jobRoutes(router, services);
  academyRoutes(router, services);

  async function handle(request) {
    const url = new URL(request.url, "http://localhost");
    const path = url.pathname;
    const method = request.method;
    if (!path.startsWith("/api/")) {
      if (method !== "GET" && method !== "HEAD") return [405, { code: "METHOD_NOT_ALLOWED" }];
      try {
        return (await serveWeb(config.webDist, path)) ?? [404, { code: "NOT_FOUND" }];
      } catch {
        return [404, { code: "NOT_FOUND" }];
      }
    }
    // CSRF defence: browsers cannot add a custom header cross-site without a CORS preflight, which we never allow.
    if (!["GET", "HEAD", "OPTIONS"].includes(method) && request.headers["x-requested-with"] !== "rebook") {
      throw new HttpError("FORBIDDEN", "Missing request header.", 403);
    }
    const found = router.match(method, path);
    if (!found) return [404, { code: "NOT_FOUND" }];
    if (found.methodNotAllowed) return [405, { code: "METHOD_NOT_ALLOWED" }];

    const authorization = /^Bearer ([A-Za-z0-9_-]{43})$/i.exec(request.headers.authorization ?? "")?.[1];
    const token = authorization ?? parseCookies(request.headers.cookie)[sessionCookieName];
    let cachedActor;
    const ctx = {
      request, url, params: found.params, token,
      ip: (config.trustProxy && String(request.headers["x-forwarded-for"] ?? "").split(",")[0].trim()) || request.socket.remoteAddress || "",
      sessionActor: () => (cachedActor ??= accounts.authenticate(token)),
      actor: () => {
        const actor = ctx.sessionActor();
        if (terms.requiredFor(actor)) {
          throw new HttpError("TERMS_REQUIRED", "Agree to the Rebook terms to continue.", 403);
        }
        return actor;
      },
      optionalActor: () => {
        try {
          return token ? ctx.actor() : undefined;
        } catch {
          return undefined;
        }
      },
    };
    return found.handler(ctx);
  }

  return createServer(async (request, response) => {
    try {
      const [status, body, headers = {}] = await handle(request);
      const isBuffer = Buffer.isBuffer(body);
      response.writeHead(status, {
        ...(isBuffer ? {} : { "content-type": "application/json; charset=utf-8" }),
        "cache-control": "no-store",
        "x-content-type-options": "nosniff",
        ...headers,
      });
      response.end(body === undefined ? undefined : isBuffer ? body : JSON.stringify(body));
    } catch (error) {
      const known = knownErrors.has(error?.name) && error.code in errorStatus;
      if (!known) log.error(error);
      if (response.headersSent) return response.end();
      response.writeHead(known ? errorStatus[error.code] : 500, {
        "content-type": "application/json; charset=utf-8", "cache-control": "no-store",
      });
      response.end(JSON.stringify(known
        ? { code: error.code, message: error.message }
        : { code: "INTERNAL_ERROR", message: "Something went wrong on our side. Please try again." }));
    }
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const config = loadConfig();
  const db = openDb(config.dbFile);
  const store = createDiskStore(config.uploadsDir);
  if (config.seedOnStart) {
    // Safe to repeat: it skips demo data that already exists.
    const { seed } = await import("../db/seeds/seed.mjs");
    console.log((await seed(db, store)) ? "Loaded the fictional demo data." : "Demo data already present.");
  }
  createApp({ config, db, store }).listen(config.port, config.host, () => {
    console.log(`Rebook API listening on http://${config.host}:${config.port}` +
      ` (demo profiles ${config.demoMode ? "on" : "off"}, Studio AI ${config.ai.disabled || !config.ai.apiKey ? "template only" : "Gemini"})`);
  });
}
