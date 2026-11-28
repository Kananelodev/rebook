// Shared fixtures for unit and integration checks. Fictional data only.
import { openDb } from "../../api/adapters/db.ts";
import { createMemoryStore } from "../../api/adapters/storage.ts";
import { createAccounts } from "../../api/domains/accounts/accounts.ts";
import { createVault } from "../../api/domains/vault/vault.ts";
import { scenePng } from "../../db/seeds/seed.mjs";

export const png = (seed = 0) => scenePng({
  width: 40, height: 30, sky: [[10 + seed, 20, 30], [200, 210, 220]], ground: [50, 60, 70], sun: [250, 250, 200],
});

/** An in-memory database with fictional users, plus helpers to get their actors. */
export function testWorld() {
  const db = openDb(":memory:");
  const store = createMemoryStore();
  const insert = (id, roles, membership) => {
    db.prepare("INSERT INTO users (id, display_name, roles, is_demo, created_at) VALUES (?, ?, ?, 1, ?)")
      .run(id, id, JSON.stringify(roles), new Date().toISOString());
    if (membership) {
      db.prepare("INSERT OR IGNORE INTO businesses (id, name, created_at) VALUES (?, ?, ?)")
        .run(membership[0], membership[0], new Date().toISOString());
      db.prepare("INSERT INTO memberships (user_id, business_id, role) VALUES (?, ?, ?)").run(id, membership[0], membership[1]);
    }
  };
  insert("thando", ["learner", "creator"]);
  insert("naledi", ["creator"]);
  insert("dlamini", ["manager"], ["car-wash", "manager"]);
  insert("cashier", ["cashier"], ["car-wash", "cashier"]);
  insert("lerato", ["client"]);
  const accounts = createAccounts(db, { demoMode: true });
  const vault = createVault(db, store);
  return { db, store, accounts, vault, actor: (id) => accounts.loadActor(id) };
}

/** A valid South African ID number (correct Luhn check digit) for tests. Fictional. */
export function saIdNumber(yymmdd = "900101", sequence = "5009", citizenship = "0") {
  const body = `${yymmdd}${sequence}${citizenship}8`;
  for (let check = 0; check <= 9; check++) {
    const digits = body + check;
    let sum = 0;
    for (let index = 0; index < 13; index++) {
      let digit = Number(digits[12 - index]);
      if (index % 2 === 1) { digit *= 2; if (digit > 9) digit -= 9; }
      sum += digit;
    }
    if (sum % 10 === 0) return digits;
  }
  throw new Error("unreachable");
}
