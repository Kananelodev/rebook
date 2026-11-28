// Small HTTP helpers shared by the route modules. No framework on purpose.

export class HttpError extends Error {
  constructor(code, message, status) {
    super(message);
    this.name = "HttpError";
    this.code = code;
    this.status = status;
  }
}

export const notFound = (message = "Not found.") => new HttpError("NOT_FOUND", message, 404);

/** Error codes from the domains, mapped to HTTP statuses. */
export const errorStatus = {
  UNAUTHENTICATED: 401, TERMS_REQUIRED: 403, FORBIDDEN: 403, NOT_FOUND: 404, INVALID_TRANSITION: 409, TERMS_LOCKED: 409,
  CONFLICT: 409, INACTIVE: 409, EXPIRED: 410, TOO_LARGE: 413, VALIDATION: 422, INVALID_TOKEN: 422,
  RATE_LIMITED: 429, VAULT_FULL: 507,
};

export async function readBody(request, limit, tooLarge) {
  const chunks = [];
  let bytes = 0;
  for await (const chunk of request) {
    bytes += chunk.length;
    if (bytes <= limit) chunks.push(chunk);
  }
  if (bytes > limit) throw tooLarge;
  return Buffer.concat(chunks);
}

/** Parses a JSON object body (up to `limit` bytes). */
export async function readJson(request, limit = 64 * 1024) {
  if (!String(request.headers["content-type"] ?? "").startsWith("application/json")) {
    throw new HttpError("VALIDATION", "Send a JSON request body.", 422);
  }
  const raw = await readBody(request, limit, new HttpError("TOO_LARGE", "Request body is too large.", 413));
  let body;
  try {
    body = JSON.parse(raw.toString("utf8"));
  } catch {
    throw new HttpError("VALIDATION", "Send a JSON request body.", 422);
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new HttpError("VALIDATION", "Send a JSON object.", 422);
  }
  return body;
}

export function attachmentName(filename) {
  return encodeURIComponent(filename).replace(/[!'()*]/g,
    (character) => "%" + character.charCodeAt(0).toString(16).toUpperCase());
}

export const download = (content, filename, type = "application/octet-stream") => [200, content, {
  "content-type": type,
  "content-disposition": `attachment; filename*=UTF-8''${attachmentName(filename)}`,
}];

export const image = (content, type, cache = "private, no-store") => [200, content, {
  "content-type": type, "cache-control": cache, "content-security-policy": "default-src 'none'; sandbox",
}];

/** Fixed-window rate limiter keyed by any string (IP, email, user). In memory, per process. */
export function createLimiter({
  max = 10, windowMs = 15 * 60 * 1000, message = "Too many attempts. Wait a few minutes and try again.",
} = {}) {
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
    if (entry.count > max) throw new HttpError("RATE_LIMITED", message, 429);
  };
}

export function parseCookies(header = "") {
  const cookies = {};
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index > 0) cookies[part.slice(0, index).trim()] = decodeURIComponent(part.slice(index + 1).trim());
  }
  return cookies;
}

/** Method + path pattern router. Patterns use :name segments, e.g. /api/bookings/:id/accept. */
export function createRouter() {
  const routes = [];
  const add = (method) => (pattern, handler) => {
    const names = [];
    const regex = new RegExp("^" + pattern.replace(/\/:(\w+)/g, (_, name) => {
      names.push(name);
      return "/([^/]+)";
    }) + "$");
    routes.push({ method, regex, names, handler });
  };
  return {
    get: add("GET"), post: add("POST"), put: add("PUT"), patch: add("PATCH"), delete: add("DELETE"),
    match(method, path) {
      let pathMatched = false;
      for (const route of routes) {
        const found = route.regex.exec(path);
        if (!found) continue;
        pathMatched = true;
        if (route.method !== method) continue;
        const params = {};
        route.names.forEach((name, index) => {
          params[name] = decodeURIComponent(found[index + 1]);
        });
        return { handler: route.handler, params };
      }
      return pathMatched ? { methodNotAllowed: true } : undefined;
    },
  };
}
