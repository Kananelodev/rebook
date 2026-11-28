import { randomBytes } from "node:crypto";

export type Role = "learner" | "creator" | "manager" | "cashier" | "client";
type BusinessRole = Extract<Role, "manager" | "cashier">;

export interface Actor {
  readonly userId: string;
  readonly roles: ReadonlyArray<Role>;
  readonly memberships: ReadonlyArray<{
    readonly businessId: string;
    readonly role: BusinessRole;
  }>;
}

interface DemoAccount extends Actor {
  readonly displayName: string;
}

const accounts: ReadonlyArray<DemoAccount> = [
  {
    userId: "demo-client", displayName: "Individual client",
    roles: ["client"], memberships: [],
  },
  {
    userId: "demo-other-client", displayName: "Other individual client",
    roles: ["client"], memberships: [],
  },
  {
    userId: "demo-thando", displayName: "Thando",
    roles: ["learner", "creator"], memberships: [],
  },
  {
    userId: "demo-naledi", displayName: "Naledi",
    roles: ["creator"], memberships: [],
  },
  {
    userId: "demo-dlamini", displayName: "Mr Dlamini",
    roles: ["manager"],
    memberships: [{ businessId: "demo-dlamini-car-wash", role: "manager" }],
  },
  {
    userId: "demo-cashier", displayName: "Car wash cashier",
    roles: ["cashier"],
    memberships: [{ businessId: "demo-dlamini-car-wash", role: "cashier" }],
  },
  {
    userId: "demo-other-cashier", displayName: "Other business cashier",
    roles: ["cashier"],
    memberships: [{ businessId: "demo-other-business", role: "cashier" }],
  },
];

const sessionDurationMs = 8 * 60 * 60 * 1000;

export class AccountError extends Error {
  readonly code: "UNAUTHENTICATED" | "FORBIDDEN";

  constructor(code: AccountError["code"], message: string) {
    super(message);
    this.name = "AccountError";
    this.code = code;
  }
}

export function requireRole(actor: Actor, role: "learner" | "creator" | "client"): void {
  if (!actor.roles.includes(role)) {
    throw new AccountError("FORBIDDEN", "This role cannot perform that action.");
  }
}

export function requireBusinessRole(actor: Actor, businessId: string, role: BusinessRole): void {
  if (!actor.memberships.some((membership) =>
    membership.businessId === businessId && membership.role === role
  )) {
    throw new AccountError("FORBIDDEN", "This role cannot act for that business.");
  }
}

/** Selectable fixture identities for an isolated demo with fictional data. */
export function createDemoAccounts(mode: "demo") {
  if (mode !== "demo") {
    throw new Error("Demo accounts can only be enabled in demo mode.");
  }
  const sessions = new Map<string, { account: DemoAccount; expiresAt: number }>();

  function sessionToken(authorization: string | undefined): string {
    return /^Bearer ([A-Za-z0-9_-]{43})$/i.exec(authorization ?? "")?.[1] ?? "";
  }

  return {
    listProfiles() {
      return accounts.map(({ userId, displayName, roles }) => ({
        userId, displayName, roles: [...roles],
      }));
    },

    signIn(userId: string, now = Date.now()) {
      const account = accounts.find((candidate) => candidate.userId === userId);
      if (!account) {
        throw new AccountError("UNAUTHENTICATED", "That demo account does not exist.");
      }
      for (const [token, session] of sessions) {
        if (session.expiresAt <= now) sessions.delete(token);
      }
      const token = randomBytes(32).toString("base64url");
      const expiresAt = now + sessionDurationMs;
      sessions.set(token, { account, expiresAt });
      return { token, expiresAt };
    },

    authenticate(authorization: string | undefined, now = Date.now()): Actor {
      const token = sessionToken(authorization);
      const session = sessions.get(token);
      if (!session || session.expiresAt <= now) {
        sessions.delete(token);
        throw new AccountError("UNAUTHENTICATED", "Sign in to continue.");
      }
      const { userId, roles, memberships } = session.account;
      return { userId, roles: [...roles], memberships: memberships.map((entry) => ({ ...entry })) };
    },

    signOut(authorization: string | undefined): void {
      sessions.delete(sessionToken(authorization));
    },
  };
}
