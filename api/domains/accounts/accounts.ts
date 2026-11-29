import { createHash, randomBytes, randomUUID, scryptSync, timingSafeEqual } from "node:crypto";
import { type Db, transaction } from "../../adapters/db.ts";

export type Role = "learner" | "creator" | "client" | "manager" | "cashier" | "admin";
export type BusinessRole = Extract<Role, "manager" | "cashier">;
export type AccountType = "creator" | "business" | "client";

export interface Actor {
  readonly userId: string;
  readonly displayName: string;
  readonly roles: ReadonlyArray<Role>;
  readonly memberships: ReadonlyArray<{
    readonly businessId: string;
    readonly businessName: string;
    readonly role: BusinessRole;
  }>;
}

type ErrorCode = "UNAUTHENTICATED" | "FORBIDDEN" | "VALIDATION" | "CONFLICT" | "NOT_FOUND";

export class AccountError extends Error {
  readonly code: ErrorCode;

  constructor(code: ErrorCode, message: string) {
    super(message);
    this.name = "AccountError";
    this.code = code;
  }
}

export const sessionDurationMs = 7 * 24 * 60 * 60 * 1000;

/** Deny by default: the actor must hold the role. */
export function requireRole(actor: Actor, role: Role): void {
  if (!actor.roles.includes(role)) {
    throw new AccountError("FORBIDDEN", "This account cannot perform that action.");
  }
}

export function requireBusinessRole(actor: Actor, businessId: string, role: BusinessRole): void {
  if (!actor.memberships.some((membership) =>
    membership.businessId === businessId && membership.role === role
  )) {
    throw new AccountError("FORBIDDEN", "This account cannot act for that business.");
  }
}

/** The first business this actor manages, if any. */
export function managedBusinessId(actor: Actor): string | undefined {
  return actor.memberships.find((membership) => membership.role === "manager")?.businessId;
}

// ---------------------------------------------------------------------------
// Passwords (scrypt, per-password salt, constant-time comparison)

const scryptParams = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(password.normalize("NFKC"), salt, 32, scryptParams);
  return `scrypt$${scryptParams.N}$${scryptParams.r}$${scryptParams.p}$${salt.toString("base64")}$${hash.toString("base64")}`;
}

export function verifyPassword(password: string, stored: string | null | undefined): boolean {
  const parts = stored?.split("$");
  if (!parts || parts.length !== 6 || parts[0] !== "scrypt") {
    // Spend comparable time so unknown emails are not distinguishable by timing.
    scryptSync(password, "rebook-no-user", 32, scryptParams);
    return false;
  }
  const [, n, r, p, salt, hash] = parts;
  const expected = Buffer.from(hash, "base64");
  const actual = scryptSync(password.normalize("NFKC"), Buffer.from(salt, "base64"), expected.length, {
    N: Number(n), r: Number(r), p: Number(p), maxmem: scryptParams.maxmem,
  });
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

// ---------------------------------------------------------------------------
// Validation

const emailPattern = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;

function cleanText(value: unknown, field: string, max: number): string {
  const text = typeof value === "string" ? value.trim() : "";
  if (!text || text.length > max || /[\x00-\x1f\x7f]/u.test(text)) {
    throw new AccountError("VALIDATION", `Enter a ${field} (up to ${max} characters).`);
  }
  return text;
}

function cleanEmail(value: unknown): string {
  const email = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (!emailPattern.test(email)) throw new AccountError("VALIDATION", "Enter a valid email address.");
  return email;
}

function checkPassword(value: unknown): string {
  if (typeof value !== "string" || value.length < 8 || value.length > 200) {
    throw new AccountError("VALIDATION", "Use a password of at least 8 characters.");
  }
  return value;
}

const tokenDigest = (token: string) => createHash("sha256").update(token).digest("hex");

export interface SignUpInput {
  email: unknown;
  password: unknown;
  displayName: unknown;
  accountType: unknown;
  businessName?: unknown;
}

export interface Session {
  token: string;
  expiresAt: number;
  actor: Actor;
}

export function createAccounts(db: Db, {
  demoMode = false,
  allowDemoAdmin = true,
  adminIds = [] as readonly string[],
} = {}) {
  function canUseDemo(roles: readonly Role[]): boolean {
    return demoMode && (allowDemoAdmin || !roles.includes("admin"));
  }

  function loadActor(userId: string): Actor | undefined {
    const user = db.prepare("SELECT id, display_name, roles, is_demo FROM users WHERE id = ?").get(userId);
    if (!user) return undefined;
    const roles: Role[] = JSON.parse(String(user.roles));
    if (!user.is_demo && adminIds.includes(userId) && !roles.includes("admin")) roles.push("admin");
    const memberships = db.prepare(`SELECT m.business_id, m.role, b.name FROM memberships m
      JOIN businesses b ON b.id = m.business_id WHERE m.user_id = ? ORDER BY b.name`).all(userId);
    return {
      userId: String(user.id),
      displayName: String(user.display_name),
      roles,
      memberships: memberships.map((row) => ({
        businessId: String(row.business_id),
        businessName: String(row.name),
        role: row.role as BusinessRole,
      })),
    };
  }

  function startSession(userId: string, now: number): Session {
    db.prepare("DELETE FROM sessions WHERE expires_at_ms <= ?").run(now);
    const token = randomBytes(32).toString("base64url");
    const expiresAt = now + sessionDurationMs;
    db.prepare("INSERT INTO sessions (token_hash, user_id, expires_at_ms) VALUES (?, ?, ?)")
      .run(tokenDigest(token), userId, expiresAt);
    return { token, expiresAt, actor: loadActor(userId)! };
  }

  function register(input: Omit<SignUpInput, "password">, passwordHash: string | null, now: number, googleSubject?: string): Session {
    const email = cleanEmail(input.email);
    const displayName = cleanText(input.displayName, "name", 80);
    const accountType = input.accountType;
    if (accountType !== "creator" && accountType !== "business" && accountType !== "client" && accountType !== "learner") {
      throw new AccountError("VALIDATION", "Choose creator, learner, business or client.");
    }
    const businessName = accountType === "business" ? cleanText(input.businessName, "business name", 120) : "";
    if (db.prepare("SELECT 1 FROM users WHERE email = ?").get(email)) {
      throw new AccountError("CONFLICT", "An account with that email already exists. Sign in instead.");
    }
    const userId = randomUUID();
    // Learners are aspiring creators: they get a Vault and a Hub so Academy work and badges are theirs.
    const roles: Role[] = accountType === "creator" ? ["creator"]
      : accountType === "learner" ? ["learner", "creator"]
      : accountType === "business" ? ["manager"] : ["client"];
    const createdAt = new Date(now).toISOString();
    transaction(db, () => {
      db.prepare(`INSERT INTO users (id, email, password_hash, display_name, roles, created_at)
        VALUES (?, ?, ?, ?, ?, ?)`).run(userId, email, passwordHash, displayName, JSON.stringify(roles), createdAt);
      if (googleSubject) db.prepare("INSERT INTO google_identities (subject, user_id) VALUES (?, ?)").run(googleSubject, userId);
      if (accountType === "business") {
        const businessId = randomUUID();
        db.prepare("INSERT INTO businesses (id, name, created_at) VALUES (?, ?, ?)").run(businessId, businessName, createdAt);
        db.prepare("INSERT INTO memberships (user_id, business_id, role) VALUES (?, ?, 'manager')").run(userId, businessId);
      }
    });
    return startSession(userId, now);
  }

  return {
    loadActor,

    signUp(input: SignUpInput, now = Date.now()): Session {
      return register(input, hashPassword(checkPassword(input.password)), now);
    },

    signInWithGoogle(identity: { subject: string; email: string; name: string }, accountType?: unknown, businessName?: unknown, now = Date.now()): Session | undefined {
      const linked = db.prepare("SELECT user_id FROM google_identities WHERE subject = ?").get(identity.subject);
      if (linked) return startSession(String(linked.user_id), now);
      if (db.prepare("SELECT 1 FROM users WHERE email = ?").get(cleanEmail(identity.email))) {
        throw new AccountError("CONFLICT", "That email already has a Rebook account. Sign in with your existing method.");
      }
      if (accountType === undefined) return undefined;
      return register({ email: identity.email, displayName: identity.name, accountType, businessName }, null, now, identity.subject);
    },

    signIn(emailInput: unknown, password: unknown, now = Date.now()): Session {
      const email = typeof emailInput === "string" ? emailInput.trim().toLowerCase() : "";
      const user = db.prepare("SELECT id, password_hash FROM users WHERE email = ?").get(email);
      if (!verifyPassword(typeof password === "string" ? password : "", user?.password_hash as string | undefined) || !user) {
        throw new AccountError("UNAUTHENTICATED", "That email and password do not match.");
      }
      return startSession(String(user.id), now);
    },

    /** Fictional seeded profiles, selectable without a password in demo mode only. */
    listDemoProfiles() {
      if (!demoMode) throw new AccountError("NOT_FOUND", "Demo profiles are turned off.");
      return db.prepare("SELECT id, display_name, roles FROM users WHERE is_demo = 1 ORDER BY created_at, display_name")
        .all().map((row) => ({
          userId: String(row.id), displayName: String(row.display_name), roles: JSON.parse(String(row.roles)) as Role[],
        })).filter((profile) => canUseDemo(profile.roles));
    },

    signInDemo(userId: unknown, now = Date.now()): Session {
      if (!demoMode) throw new AccountError("NOT_FOUND", "Demo profiles are turned off.");
      const user = typeof userId === "string" &&
        db.prepare("SELECT id, roles FROM users WHERE id = ? AND is_demo = 1").get(userId);
      if (!user || !canUseDemo(JSON.parse(String(user.roles)))) {
        throw new AccountError("UNAUTHENTICATED", "That demo profile does not exist.");
      }
      return startSession(String(user.id), now);
    },

    authenticate(token: string | undefined, now = Date.now()): Actor {
      const session = token
        ? db.prepare("SELECT user_id, expires_at_ms FROM sessions WHERE token_hash = ?").get(tokenDigest(token))
        : undefined;
      if (!session || Number(session.expires_at_ms) <= now) {
        if (token) db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(tokenDigest(token));
        throw new AccountError("UNAUTHENTICATED", "Sign in to continue.");
      }
      const actor = loadActor(String(session.user_id));
      const demo = actor && db.prepare("SELECT is_demo FROM users WHERE id = ?").get(actor.userId)?.is_demo;
      if (!actor || (demo && !canUseDemo(actor.roles))) {
        db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(tokenDigest(token!));
        throw new AccountError("UNAUTHENTICATED", "Sign in to continue.");
      }
      return actor;
    },

    signOut(token: string | undefined): void {
      if (token) db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(tokenDigest(token));
    },

    /** Display names for a set of user ids (for booking views). */
    displayNames(ids: Iterable<string>): Map<string, string> {
      const names = new Map<string, string>();
      const statement = db.prepare("SELECT display_name FROM users WHERE id = ?");
      for (const id of new Set(ids)) {
        const row = statement.get(id);
        if (row) names.set(id, String(row.display_name));
      }
      return names;
    },

    businessName(businessId: string): string | undefined {
      const row = db.prepare("SELECT name FROM businesses WHERE id = ?").get(businessId);
      return row ? String(row.name) : undefined;
    },
  };
}

export type Accounts = ReturnType<typeof createAccounts>;
