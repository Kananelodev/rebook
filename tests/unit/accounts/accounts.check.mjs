import assert from "node:assert/strict";
import test from "node:test";
import { openDb } from "../../../api/adapters/db.ts";
import {
  createAccounts, hashPassword, requireBusinessRole, requireRole, verifyPassword,
} from "../../../api/domains/accounts/accounts.ts";
import { testWorld } from "../../helpers/fixtures.mjs";

const forbidden = { code: "FORBIDDEN" };
const unauthenticated = { code: "UNAUTHENTICATED" };

test("passwords are salted scrypt hashes and verify only the right password", () => {
  const first = hashPassword("correct horse");
  assert.notEqual(first, hashPassword("correct horse"));
  assert.match(first, /^scrypt\$/);
  assert.equal(verifyPassword("correct horse", first), true);
  assert.equal(verifyPassword("wrong horse", first), false);
  assert.equal(verifyPassword("anything", null), false);
});

test("sign-up creates the right roles; a business account manages its new business", () => {
  const accounts = createAccounts(openDb(":memory:"));
  const creator = accounts.signUp({ email: "Ayanda@Example.com", password: "password1", displayName: "Ayanda", accountType: "creator" });
  requireRole(creator.actor, "creator");
  const business = accounts.signUp({
    email: "owner@example.com", password: "password1", displayName: "Owner", accountType: "business", businessName: "Kasi Coffee",
  });
  const [membership] = business.actor.memberships;
  assert.equal(membership.businessName, "Kasi Coffee");
  requireBusinessRole(business.actor, membership.businessId, "manager");
  assert.throws(() => requireBusinessRole(business.actor, membership.businessId, "cashier"), forbidden);
  const client = accounts.signUp({ email: "client@example.com", password: "password1", displayName: "C", accountType: "client" });
  requireRole(client.actor, "client");
  assert.throws(() => requireRole(client.actor, "creator"), forbidden);
});

test("sign-up validates input and rejects duplicate emails", () => {
  const accounts = createAccounts(openDb(":memory:"));
  const base = { email: "a@example.com", password: "password1", displayName: "A", accountType: "creator" };
  accounts.signUp(base);
  assert.throws(() => accounts.signUp({ ...base, email: "A@EXAMPLE.COM" }), { code: "CONFLICT" });
  assert.throws(() => accounts.signUp({ ...base, email: "b@example.com", password: "short" }), { code: "VALIDATION" });
  assert.throws(() => accounts.signUp({ ...base, email: "not-an-email" }), { code: "VALIDATION" });
  assert.throws(() => accounts.signUp({ ...base, email: "c@example.com", accountType: "admin" }), { code: "VALIDATION" });
  assert.throws(() => accounts.signUp({ ...base, email: "d@example.com", accountType: "business" }), { code: "VALIDATION" });
});

test("sign-in, sessions, expiry and sign-out", () => {
  const accounts = createAccounts(openDb(":memory:"));
  accounts.signUp({ email: "a@example.com", password: "password1", displayName: "A", accountType: "creator" }, 0);
  assert.throws(() => accounts.signIn("a@example.com", "wrong-pass"), unauthenticated);
  assert.throws(() => accounts.signIn("nobody@example.com", "password1"), unauthenticated);
  const { token, expiresAt } = accounts.signIn(" A@example.com ", "password1", 1000);
  assert.equal(accounts.authenticate(token, expiresAt - 1).displayName, "A");
  assert.throws(() => accounts.authenticate(token, expiresAt), unauthenticated);
  const next = accounts.signIn("a@example.com", "password1");
  accounts.signOut(next.token);
  assert.throws(() => accounts.authenticate(next.token), unauthenticated);
  assert.throws(() => accounts.authenticate(undefined), unauthenticated);
  assert.throws(() => accounts.authenticate("forged"), unauthenticated);
});

test("the demo picker works only in demo mode and only for seeded profiles", () => {
  const world = testWorld();
  assert.equal(world.accounts.listDemoProfiles().length, 5);
  assert.equal(world.accounts.signInDemo("thando").actor.userId, "thando");
  assert.throws(() => world.accounts.signInDemo("nobody"), unauthenticated);
  const production = createAccounts(world.db, { demoMode: false });
  assert.throws(() => production.listDemoProfiles(), { code: "NOT_FOUND" });
  assert.throws(() => production.signInDemo("thando"), { code: "NOT_FOUND" });
});

test("a cashier is limited to their own business", () => {
  const world = testWorld();
  const cashier = world.actor("cashier");
  requireBusinessRole(cashier, "car-wash", "cashier");
  assert.throws(() => requireBusinessRole(cashier, "car-wash", "manager"), forbidden);
  assert.throws(() => requireBusinessRole(cashier, "other-business", "cashier"), forbidden);
});

test("Google onboarding uses the existing session and keeps the account linked to the same subject", () => {
  const accounts = createAccounts(openDb(":memory:"));
  const identity = { subject: "google-subject-1", email: "google-owner@example.com", name: "Google Owner" };
  assert.equal(accounts.signInWithGoogle(identity), undefined);
  const created = accounts.signInWithGoogle(identity, "business", "Dlamini Car Wash");
  assert.equal(created.actor.memberships[0].businessName, "Dlamini Car Wash");
  assert.equal(accounts.authenticate(created.token).userId, created.actor.userId);
  assert.equal(accounts.signInWithGoogle({ ...identity, email: "new@example.com" }).actor.userId, created.actor.userId);
  assert.throws(() => accounts.signInWithGoogle({ ...identity, subject: "other-subject" }, "creator"), { code: "CONFLICT" });

  accounts.signUp({ email: "password@example.com", password: "password1", displayName: "Existing", accountType: "client" });
  assert.throws(() => accounts.signInWithGoogle({
    ...identity, subject: "third-subject", email: "password@example.com",
  }), { code: "CONFLICT" });
  assert.equal(accounts.signIn("password@example.com", "password1").actor.displayName, "Existing");
});

test("hosted demo sessions cannot grant admin access and only regular allowlisted accounts gain it", () => {
  const { db, accounts } = testWorld();
  db.prepare("INSERT INTO users (id, display_name, roles, is_demo, created_at) VALUES (?, ?, ?, 1, ?)")
    .run("demo-admin", "Demo admin", '["admin"]', new Date().toISOString());
  const oldAdmin = accounts.signInDemo("demo-admin");
  const demoCreator = accounts.signInDemo("thando");
  const regular = accounts.signUp({
    email: "team@example.com", password: "a-good-password", displayName: "Team", accountType: "client",
  });
  const hosted = createAccounts(db, {
    demoMode: true, allowDemoAdmin: false, adminIds: [regular.actor.userId, "thando"],
  });
  assert.ok(!hosted.listDemoProfiles().some((profile) => profile.roles.includes("admin")));
  assert.throws(() => hosted.signInDemo("demo-admin"), unauthenticated);
  assert.throws(() => hosted.authenticate(oldAdmin.token), unauthenticated);
  assert.throws(() => accounts.authenticate(oldAdmin.token), unauthenticated);
  assert.ok(!hosted.authenticate(demoCreator.token).roles.includes("admin"));
  assert.ok(hosted.authenticate(regular.token).roles.includes("admin"));
  assert.ok(!accounts.authenticate(regular.token).roles.includes("admin"));
  assert.throws(() => createAccounts(db).authenticate(demoCreator.token), unauthenticated);
});
