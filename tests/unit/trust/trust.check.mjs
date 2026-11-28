import assert from "node:assert/strict";
import test from "node:test";
import { createTrust } from "../../../api/domains/trust/verification.ts";
import { checkCipcNumber, checkSaIdNumber, normaliseSaMobile } from "../../../api/domains/trust/checks.ts";
import { createHub } from "../../../api/domains/creators/hub.ts";
import { png, saIdNumber, testWorld } from "../../helpers/fixtures.mjs";

const pdf = Buffer.from("%PDF-1.4 fictional proof of address");

function setup() {
  const world = testWorld();
  world.db.prepare("INSERT INTO users (id, display_name, roles, is_demo, created_at) VALUES ('admin', 'Admin', '[\"admin\"]', 0, ?)")
    .run(new Date().toISOString());
  world.db.prepare("UPDATE users SET email = id || '@example.com'").run();
  const sent = [];
  const trust = createTrust(world.db, world.store, { send: async (...args) => { sent.push(args); } }, { demoMode: true });
  return { ...world, trust, sent };
}

async function verifyContact(trust, actor) {
  const email = await trust.sendCode(actor, "email");
  trust.confirmCode(actor, "email", email.demoCode);
  const phone = await trust.sendCode(actor, "phone", "082 123 4567");
  trust.confirmCode(actor, "phone", phone.demoCode);
}

async function verifyId(world, userId, idNumber = saIdNumber()) {
  const actor = world.actor(userId);
  await verifyContact(world.trust, actor);
  const v = world.trust.startPerson(actor, { legalName: "Test Person", idNumber, consent: true });
  world.trust.addDocument(actor, v.id, "id_document", png(1));
  world.trust.addDocument(actor, v.id, "selfie", png(2));
  world.trust.submit(actor, v.id);
  return world.trust.decide(world.actor("admin"), v.id, "approved");
}

test("SA ID numbers: length, real date of birth, citizenship digit, Luhn check digit and age", () => {
  const today = new Date("2026-11-28T00:00:00Z");
  const valid = checkSaIdNumber(saIdNumber("900101"), today);
  assert.equal(valid.valid, true);
  assert.equal(valid.dateOfBirth, "1990-01-01");
  assert.equal(valid.age, 36);
  assert.equal(checkSaIdNumber(saIdNumber("100615"), today).age, 16);
  assert.equal(checkSaIdNumber("123", today).valid, false);
  assert.equal(checkSaIdNumber(saIdNumber("901332"), today).valid, false); // no 32nd day
  const good = saIdNumber("900101");
  const badCheck = good.slice(0, 12) + ((Number(good[12]) + 1) % 10);
  assert.match(checkSaIdNumber(badCheck, today).reason, /check digit/);
  assert.equal(checkSaIdNumber(saIdNumber("900101", "5009", "3"), today).valid, false);
});

test("CIPC numbers and SA mobile numbers", () => {
  assert.equal(checkCipcNumber("2021/123456/07").valid, true);
  for (const bad of ["2021-123456-07", "21/123456/07", "1800/123456/07", "2999/123456/07"]) {
    assert.equal(checkCipcNumber(bad, new Date("2026-11-28")).valid, false, bad);
  }
  assert.equal(normaliseSaMobile("082 123 4567"), "+27821234567");
  assert.equal(normaliseSaMobile("+27 82 123 4567"), "+27821234567");
  assert.equal(normaliseSaMobile("021 123 4567"), undefined); // landline
  assert.equal(normaliseSaMobile("12345"), undefined);
});

test("contact codes: hashed, expire, limited attempts, and verify email and phone", async () => {
  const world = setup();
  const thando = world.actor("thando");
  assert.equal(world.trust.status(thando).level, 0);
  const sent = await world.trust.sendCode(thando, "email");
  assert.match(sent.demoCode, /^\d{6}$/);
  assert.ok(world.sent[0][2].includes(sent.demoCode)); // delivered through the messenger
  const stored = world.db.prepare("SELECT code_hash FROM contact_codes WHERE user_id = 'thando'").get();
  assert.notEqual(stored.code_hash, sent.demoCode);
  assert.throws(() => world.trust.confirmCode(thando, "email", "000000"), { code: "VALIDATION" });
  world.trust.confirmCode(thando, "email", sent.demoCode);
  assert.equal(world.trust.isContactVerified("thando"), false); // phone still missing

  await assert.rejects(world.trust.sendCode(thando, "phone", "021 123 4567"), { code: "VALIDATION" });
  const phone = await world.trust.sendCode(thando, "phone", "0821234567", 1000);
  assert.throws(() => world.trust.confirmCode(thando, "phone", phone.demoCode, 1000 + 11 * 60 * 1000), { code: "EXPIRED" });
  const again = await world.trust.sendCode(thando, "phone", "0821234567");
  for (let i = 0; i < 5; i++) assert.throws(() => world.trust.confirmCode(thando, "phone", "999999"));
  assert.throws(() => world.trust.confirmCode(thando, "phone", again.demoCode), { code: "EXPIRED" });
  const last = await world.trust.sendCode(thando, "phone", "0821234567");
  world.trust.confirmCode(thando, "phone", last.demoCode);
  const status = world.trust.status(thando);
  assert.equal(status.level, 1);
  assert.equal(status.contact.phone.target, "+27821234567");
});

test("identity: needs contact, consent, adulthood and both photos; admins decide and documents are deleted", async () => {
  const world = setup();
  const thando = world.actor("thando");
  const input = { legalName: "Thando Mokoena", idNumber: saIdNumber(), consent: true };
  assert.throws(() => world.trust.startPerson(thando, input), { code: "VALIDATION" }); // contact first
  await verifyContact(world.trust, thando);
  assert.throws(() => world.trust.startPerson(thando, { ...input, consent: false }), /consent/);
  assert.throws(() => world.trust.startPerson(thando, { ...input, idNumber: saIdNumber("150101") }), /18 or older/);
  const v = world.trust.startPerson(thando, input);
  assert.equal(v.details.idNumberMasked.endsWith(input.idNumber.slice(-4)), true);
  assert.equal(JSON.stringify(v.details).includes(input.idNumber), false); // full number never stored
  assert.throws(() => world.trust.startPerson(thando, input), { code: "CONFLICT" });
  assert.throws(() => world.trust.addDocument(thando, v.id, "selfie", Buffer.from("not an image")), { code: "VALIDATION" });
  assert.throws(() => world.trust.addDocument(thando, v.id, "business_proof", png()), { code: "VALIDATION" });
  world.trust.addDocument(thando, v.id, "id_document", png(1));
  assert.throws(() => world.trust.submit(thando, v.id), /selfie/);
  world.trust.addDocument(thando, v.id, "selfie", png(2));
  assert.equal(world.trust.submit(thando, v.id).status, "pending");
  assert.throws(() => world.trust.addDocument(thando, v.id, "selfie", png(3)), { code: "CONFLICT" });

  // Only admins see the queue and documents; nobody reviews their own.
  assert.throws(() => world.trust.queue(thando), { code: "FORBIDDEN" });
  assert.throws(() => world.trust.document(thando, v.id, "selfie"), { code: "FORBIDDEN" });
  const admin = world.actor("admin");
  assert.equal(world.trust.queue(admin).length, 1);
  assert.ok(world.trust.document(admin, v.id, "selfie").content.length > 0);
  assert.throws(() => world.trust.decide(admin, v.id, "rejected", ""), { code: "VALIDATION" }); // reason required

  const decided = world.trust.decide(admin, v.id, "approved");
  assert.equal(decided.status, "approved");
  assert.deepEqual(decided.documents, []);
  assert.equal(world.store.get(`kyc-${v.id}-selfie`), undefined); // deleted after decision
  const hashes = JSON.parse(world.db.prepare("SELECT document_hashes FROM verifications WHERE id = ?").get(v.id).document_hashes);
  assert.deepEqual(Object.keys(hashes).sort(), ["id_document", "selfie"]);
  assert.throws(() => world.trust.document(admin, v.id, "selfie"), { code: "NOT_FOUND" });
  assert.equal(world.trust.status(thando).level, 2);
});

test("a rejection explains why and the person can try again; an ID number can't be reused", async () => {
  const world = setup();
  const lerato = world.actor("lerato");
  await verifyContact(world.trust, lerato);
  const id = saIdNumber("880512", "0042");
  const v = world.trust.startPerson(lerato, { legalName: "Lerato Nkosi", idNumber: id, consent: true });
  world.trust.addDocument(lerato, v.id, "id_document", png(1));
  world.trust.addDocument(lerato, v.id, "selfie", png(2));
  world.trust.submit(lerato, v.id);
  const rejected = world.trust.decide(world.actor("admin"), v.id, "rejected", "The ID photo is blurry. Retake it in good light.");
  assert.equal(world.trust.status(lerato).identity.reason, rejected.reason);
  const retry = world.trust.startPerson(lerato, { legalName: "Lerato Nkosi", idNumber: id, consent: true });
  assert.equal(retry.status, "collecting");

  await verifyId(world, "naledi", saIdNumber("920202", "0101"));
  const thando = world.actor("thando");
  await verifyContact(world.trust, thando);
  assert.throws(() => world.trust.startPerson(thando, { legalName: "X", idNumber: saIdNumber("920202", "0101"), consent: true }),
    { code: "CONFLICT" });
});

test("businesses: manager only, after their own ID; CIPC number and proof (PDF allowed)", async () => {
  const world = setup();
  const dlamini = world.actor("dlamini");
  const input = { registeredName: "Dlamini Car Wash (Pty) Ltd", registrationNumber: "2021/123456/07", consent: true };
  assert.throws(() => world.trust.startBusiness(world.actor("thando"), input), { code: "FORBIDDEN" });
  assert.throws(() => world.trust.startBusiness(dlamini, input), /own ID first/);
  await verifyId(world, "dlamini");
  assert.throws(() => world.trust.startBusiness(dlamini, { ...input, registrationNumber: "123" }), /CIPC format/);
  const b = world.trust.startBusiness(dlamini, input);
  world.trust.addDocument(dlamini, b.id, "business_proof", pdf);
  world.trust.submit(dlamini, b.id);
  assert.equal(world.trust.document(world.actor("admin"), b.id, "business_proof").contentType, "application/pdf");
  world.trust.decide(world.actor("admin"), b.id, "approved");
  assert.equal(world.trust.isBusinessVerified("car-wash"), true);
  assert.equal(world.trust.status(dlamini).businessVerified, true);
});

test("marketplace gate: only ID-verified creators can publish services", async () => {
  const world = setup();
  const hub = createHub(world.db, world.store, world.vault, world.trust);
  const thando = world.actor("thando");
  hub.saveProfile(thando, { handle: "thando", displayName: "Thando", discipline: "Photographer", links: [] });
  const base = { title: "Shoot", priceCents: 50000, deliverables: "10 photos", usageRights: "Web" };
  assert.throws(() => hub.addService(thando, { ...base, published: true }), /Verify your ID/);
  const draft = hub.addService(thando, base); // drafts are fine
  assert.throws(() => hub.setServicePublished(thando, draft.id, true), /Verify your ID/);
  await verifyId(world, "thando");
  assert.equal(hub.setServicePublished(thando, draft.id, true).published, true);
  hub.setProfilePublished(thando, true);
  assert.equal(hub.publicProfile("thando").idVerified, true);
  assert.equal(hub.listPublic()[0].idVerified, true);
});

test("reports reach admins, who can dismiss them or hide the profile", () => {
  const world = setup();
  const hub = createHub(world.db, world.store, world.vault);
  const thando = world.actor("thando");
  hub.saveProfile(thando, { handle: "thando", displayName: "Thando", discipline: "Photographer", links: [] });
  hub.setProfilePublished(thando, true);
  assert.throws(() => world.trust.report(world.actor("lerato"), { handle: "nobody", reason: "other" }), { code: "NOT_FOUND" });
  assert.throws(() => world.trust.report(world.actor("lerato"), { handle: "thando", reason: "rude" }), { code: "VALIDATION" });
  const report = world.trust.report(world.actor("lerato"), { handle: "thando", reason: "stolen_work", details: "Not their photos" });
  assert.throws(() => world.trust.reports(world.actor("lerato")), { code: "FORBIDDEN" });
  assert.equal(world.trust.reports(world.actor("admin"))[0].reason, "stolen_work");
  world.trust.resolveReport(world.actor("admin"), report.id, "hidden");
  assert.throws(() => hub.publicProfile("thando"), { code: "NOT_FOUND" });
  assert.equal(world.trust.reports(world.actor("admin")).length, 0);
});
