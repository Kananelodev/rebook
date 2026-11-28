import assert from "node:assert/strict";
import test from "node:test";
import {
  createDemoAccounts,
  requireBusinessRole,
  requireRole,
} from "../../../api/domains/accounts/demo-accounts.ts";

const business = "demo-dlamini-car-wash";
const forbidden = { code: "FORBIDDEN" };
const unauthenticated = { code: "UNAUTHENTICATED" };

function actorFor(accounts, id) {
  const { token } = accounts.signIn(id, 1000);
  return accounts.authenticate(`Bearer ${token}`, 2000);
}

test("learner and creator profiles grant the appropriate roles", () => {
  const accounts = createDemoAccounts("demo");
  const thando = actorFor(accounts, "demo-thando");
  const naledi = actorFor(accounts, "demo-naledi");
  requireRole(thando, "learner");
  requireRole(thando, "creator");
  requireRole(naledi, "creator");
  assert.throws(() => requireRole(naledi, "learner"), forbidden);
  assert.throws(() => requireBusinessRole(thando, business, "manager"), forbidden);
});

test("only the assigned business and role can authorise each action", () => {
  const accounts = createDemoAccounts("demo");
  const cashier = actorFor(accounts, "demo-cashier");
  const otherCashier = actorFor(accounts, "demo-other-cashier");
  const manager = actorFor(accounts, "demo-dlamini");
  requireBusinessRole(cashier, business, "cashier");
  requireBusinessRole(manager, business, "manager");
  assert.throws(() => requireBusinessRole(otherCashier, business, "cashier"), forbidden);
  assert.throws(() => requireBusinessRole(cashier, business, "manager"), forbidden);
  assert.throws(() => requireBusinessRole(manager, business, "cashier"), forbidden);
});

test("sessions reject unknown accounts, missing tokens, logout and expiry", () => {
  const accounts = createDemoAccounts("demo");
  assert.throws(() => accounts.signIn("unknown"), unauthenticated);
  assert.throws(() => accounts.authenticate(undefined), unauthenticated);
  assert.throws(() => accounts.authenticate("Bearer forged"), unauthenticated);
  const { token, expiresAt } = accounts.signIn("demo-cashier", 1000);
  const header = `Bearer ${token}`;
  assert.equal(accounts.authenticate(header, expiresAt - 1).userId, "demo-cashier");
  assert.throws(() => accounts.authenticate(header, expiresAt), unauthenticated);
  const next = accounts.signIn("demo-cashier", expiresAt);
  accounts.signOut(`Bearer ${next.token}`);
  assert.throws(() => accounts.authenticate(`Bearer ${next.token}`, expiresAt), unauthenticated);
});

test("mutating an actor returned to a caller cannot change server memberships", () => {
  const accounts = createDemoAccounts("demo");
  const actor = actorFor(accounts, "demo-cashier");
  actor.memberships[0].businessId = "demo-other-business";
  const freshActor = actorFor(accounts, "demo-cashier");
  assert.throws(() => requireBusinessRole(freshActor, "demo-other-business", "cashier"), forbidden);
  requireBusinessRole(freshActor, business, "cashier");
});

test("demo identity selection cannot be created in production mode", () => {
  assert.throws(() => createDemoAccounts("production"), /demo mode/);
});
