import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { createVault, integrityNotice, VaultError } from "../../../api/domains/vault/vault.ts";
import { testWorld } from "../../helpers/fixtures.mjs";

function createDemoVault() {
  return testWorld().vault;
}

const creator = { userId: "thando", roles: ["learner", "creator"], memberships: [] };
const otherCreator = { userId: "naledi", roles: ["creator"], memberships: [] };
const cashier = {
  userId: "demo-cashier", roles: ["cashier"],
  memberships: [{ businessId: "demo-dlamini-car-wash", role: "cashier" }],
};
const bytes = (text) => Buffer.from(text);
const sha256 = (buffer) => createHash("sha256").update(buffer).digest("hex");

test("records optional project, version and publication link", () => {
  const vault = createDemoVault();
  const saved = vault.save(creator, "shoot.jpg", bytes("photo"), {
    project: "  Car-wash shoot ", version: "v2", publicationUrl: "https://example.com/post/1",
  });
  assert.equal(saved.project, "Car-wash shoot");
  assert.equal(saved.version, "v2");
  assert.equal(saved.publicationUrl, "https://example.com/post/1");
  assert.equal(saved.sha256, sha256(bytes("photo")));

  const plain = vault.save(creator, "plain.jpg", bytes("plain"));
  assert.deepEqual(Object.keys(plain).sort(), ["filename", "id", "sha256", "sizeBytes", "uploadedAt"]);
  const blank = vault.save(creator, "blank.jpg", bytes("blank"), { project: "  ", publicationUrl: "" });
  assert.equal("project" in blank, false);
  assert.equal("publicationUrl" in blank, false);
});

test("rejects unsafe or oversized details", () => {
  const vault = createDemoVault();
  for (const publicationUrl of ["javascript:alert(1)", "not a link", "ftp://example.com/x",
    "https://example.com/" + "a".repeat(600)]) {
    assert.throws(() => vault.save(creator, "x.jpg", bytes("x"), { publicationUrl }),
      (error) => error instanceof VaultError && error.code === "VALIDATION", publicationUrl);
  }
  assert.throws(() => vault.save(creator, "x.jpg", bytes("x"), { project: "a".repeat(121) }), VaultError);
  assert.throws(() => vault.save(creator, "x.jpg", bytes("x"), { version: "v1\n" + "x" }), VaultError);
});

test("lists and exports only the owner's assets, newest first", () => {
  const vault = createDemoVault();
  const first = vault.save(creator, "first.txt", bytes("one"));
  const second = vault.save(creator, "second.txt", bytes("two"), { project: "Demo" });
  vault.save(otherCreator, "theirs.txt", bytes("not yours"));

  assert.deepEqual(vault.listForOwner(creator).map((asset) => asset.id), [second.id, first.id]);
  assert.deepEqual(vault.listForOwner(otherCreator).map((asset) => asset.filename), ["theirs.txt"]);
  assert.throws(() => vault.listForOwner(cashier), { code: "FORBIDDEN" });

  const archive = vault.exportForOwner(creator, new Date("2026-11-28T10:00:00Z"));
  assert.equal(archive.format, "rebook-vault-export/v1");
  assert.equal(archive.exportedAt, "2026-11-28T10:00:00.000Z");
  assert.equal(archive.ownerId, "thando");
  assert.equal(archive.notice, integrityNotice);
  assert.equal(archive.assets.length, 2);
  for (const asset of archive.assets) {
    assert.equal(sha256(Buffer.from(asset.contentBase64, "base64")), asset.sha256);
  }
  assert.equal(archive.assets.find((asset) => asset.id === second.id).project, "Demo");
  assert.throws(() => vault.exportForOwner(cashier), { code: "FORBIDDEN" });
});

test("returned records cannot change what the vault stores", () => {
  const vault = createDemoVault();
  const saved = vault.save(creator, "file.txt", bytes("abc"));
  saved.sha256 = "tampered";
  vault.listForOwner(creator)[0].filename = "renamed.txt";
  const [stored] = vault.listForOwner(creator);
  assert.equal(stored.sha256, sha256(bytes("abc")));
  assert.equal(stored.filename, "file.txt");
});

test("the notice says what a fingerprint does not prove", () => {
  assert.match(integrityNotice, /does not prove copyright ownership or authorship/);
});

test("originals survive a new vault instance over the same database", () => {
  const world = testWorld();
  const saved = world.vault.save(creator, "keep.txt", bytes("kept"));
  const reopened = createVault(world.db, world.store);
  const found = reopened.findForOwner(creator, saved.id);
  assert.equal(found.content.toString(), "kept");
  assert.equal(reopened.findForOwner(otherCreator, saved.id), undefined);
});
