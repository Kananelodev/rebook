import assert from "node:assert/strict";
import test from "node:test";
import sharp from "sharp";
import { createHub, publicCopy } from "../../../api/domains/creators/hub.ts";
import { png, testWorld } from "../../helpers/fixtures.mjs";

function setup() {
  const world = testWorld();
  const hub = createHub(world.db, world.store, world.vault);
  const thando = world.actor("thando");
  hub.saveProfile(thando, { handle: "thando", displayName: "Thando", discipline: "Photographer", bio: "Hi", links: [] });
  return { ...world, hub, thando };
}

test("a Vault image is only published after explicit permission, as a separate copy", async () => {
  const { hub, vault, thando, store } = setup();
  const asset = vault.save(thando, "a.png", png());
  const draft = await hub.addItem(thando, { vaultAssetId: asset.id, title: "Shot" });
  assert.equal(draft.published, false);
  assert.equal(draft.permissionConfirmedAt, undefined);
  await assert.rejects(hub.publishItem(thando, draft.id, false), { code: "VALIDATION" });
  const item = await hub.publishItem(thando, draft.id, true);
  assert.equal(item.published, true);
  assert.ok(item.permissionConfirmedAt);
  assert.ok(store.get(`published-${item.id}`));
  hub.setProfilePublished(thando, true);
  const media = hub.publicMedia(item.id);
  assert.equal(media.contentType, "image/jpeg");
  assert.notDeepEqual(media.content, vault.findForOwner(thando, asset.id).content);
});

test("the public page shows only published work and never Vault identifiers or fingerprints", async () => {
  const { hub, vault, thando } = setup();
  const shown = vault.save(thando, "shown.png", png(1));
  const hidden = vault.save(thando, "hidden.png", png(2));
  const item = await hub.addItem(thando, { vaultAssetId: shown.id, title: "Shown", permissionConfirmed: true });
  await hub.addItem(thando, { vaultAssetId: hidden.id, title: "Hidden" });
  hub.addService(thando, { title: "Shoot", priceCents: 50000, deliverables: "10 photos", usageRights: "Web", published: true });
  hub.addService(thando, { title: "Secret", priceCents: 1000, deliverables: "x", usageRights: "y" });
  assert.throws(() => hub.publicProfile("thando"), { code: "NOT_FOUND" });
  hub.setProfilePublished(thando, true);

  const page = hub.publicProfile("thando");
  assert.deepEqual(page.items.map((entry) => entry.title), ["Shown"]);
  assert.deepEqual(page.services.map((entry) => entry.title), ["Shoot"]);
  const json = JSON.stringify(page);
  for (const secret of [shown.id, hidden.id, shown.sha256, "Secret", "followers"]) {
    assert.equal(json.includes(secret), false, secret);
  }
  assert.equal(page.items[0].mediaUrl, `/api/public/media/${item.id}`);
});

test("unpublishing removes the public copy but leaves the Vault original", async () => {
  const { hub, vault, thando, store } = setup();
  const asset = vault.save(thando, "a.png", png());
  const item = await hub.addItem(thando, { vaultAssetId: asset.id, title: "Shot", permissionConfirmed: true });
  hub.setProfilePublished(thando, true);
  hub.unpublishItem(thando, item.id);
  assert.equal(hub.publicMedia(item.id), undefined);
  assert.equal(store.get(`published-${item.id}`), undefined);
  assert.equal(hub.publicProfile("thando").items.length, 0);
  assert.ok(vault.findForOwner(thando, asset.id));
});

test("hiding the profile hides its media too", async () => {
  const { hub, vault, thando } = setup();
  const item = await hub.addItem(thando, { vaultAssetId: vault.save(thando, "a.png", png()).id, title: "S", permissionConfirmed: true });
  hub.setProfilePublished(thando, true);
  assert.ok(hub.publicMedia(item.id));
  hub.setProfilePublished(thando, false);
  assert.equal(hub.publicMedia(item.id), undefined);
});

test("creators can only use their own image files from the Vault", async () => {
  const { hub, vault, thando, actor } = setup();
  const naledi = actor("naledi");
  const theirs = vault.save(naledi, "theirs.png", png());
  await assert.rejects(hub.addItem(thando, { vaultAssetId: theirs.id, title: "Mine?", permissionConfirmed: true }), { code: "NOT_FOUND" });
  const text = vault.save(thando, "notes.txt", Buffer.from("not an image"));
  await assert.rejects(hub.addItem(thando, { vaultAssetId: text.id, title: "Notes", permissionConfirmed: true }), { code: "VALIDATION" });
  await assert.rejects(hub.addItem(actor("dlamini"), { vaultAssetId: theirs.id, title: "x" }), { code: "FORBIDDEN" });
});

test("handles are unique, well-formed and not reserved", async () => {
  const { hub, actor } = setup();
  const naledi = actor("naledi");
  const profile = { displayName: "N", links: [] };
  assert.throws(() => hub.saveProfile(naledi, { ...profile, handle: "THANDO" }), { code: "CONFLICT" });
  for (const handle of ["a", "api", "has space", "-dash", "x".repeat(40)]) {
    assert.throws(() => hub.saveProfile(naledi, { ...profile, handle }), { code: "VALIDATION" }, handle);
  }
  assert.throws(() => hub.saveProfile(naledi, { ...profile, handle: "naledi", links: [{ label: "x", url: "javascript:alert(1)" }] }),
    { code: "VALIDATION" });
  assert.equal(hub.saveProfile(naledi, { ...profile, handle: "Naledi-Sound" }).handle, "naledi-sound");
});

test("services validate price and are bookable only when published", async () => {
  const { hub, thando } = setup();
  const base = { title: "Shoot", deliverables: "10 photos", usageRights: "Web" };
  for (const priceCents of [0, -5, 10.5, 20_000_000, "500"]) {
    assert.throws(() => hub.addService(thando, { ...base, priceCents }), { code: "VALIDATION" }, String(priceCents));
  }
  const service = hub.addService(thando, { ...base, priceCents: 50000 });
  hub.setProfilePublished(thando, true);
  assert.throws(() => hub.publishedService("thando", service.id), { code: "NOT_FOUND" });
  hub.setServicePublished(thando, service.id, true);
  assert.equal(hub.publishedService("thando", service.id).service.priceCents, 50000);
  assert.equal(hub.listPublic()[0].fromPriceCents, 50000);
});

test("public copies drop camera metadata such as GPS location", async () => {
  const withExif = await sharp({ create: { width: 64, height: 48, channels: 3, background: "#c84" } })
    .withExif({ IFD0: { Artist: "Thando", Copyright: "Thando 2026" } }).jpeg().toBuffer();
  assert.ok((await sharp(withExif).metadata()).exif, "fixture should carry EXIF");
  const copy = await publicCopy(withExif);
  const meta = await sharp(copy).metadata();
  assert.equal(meta.format, "jpeg");
  assert.equal(meta.exif, undefined);
  await assert.rejects(publicCopy(Buffer.from("not an image")), { code: "VALIDATION" });
});

test("outside demo mode, fictional sample creators are hidden from every public view", () => {
  const world = testWorld();
  world.db.prepare("UPDATE users SET is_demo = 0 WHERE id = 'naledi'").run();
  const hub = createHub(world.db, world.store, world.vault, undefined, { hideSamples: true });
  for (const [id, handle] of [["thando", "thando"], ["naledi", "naledi"]]) {
    const actor = world.actor(id);
    hub.saveProfile(actor, { handle, displayName: id, discipline: "Photographer", bio: "Hi", links: [] });
    hub.addService(actor, { title: "Shoot", priceCents: 50000, deliverables: "10 photos", usageRights: "Web", published: true });
    hub.setProfilePublished(actor, true);
  }
  assert.deepEqual(hub.listPublic().map((card) => card.handle), ["naledi"]);
  assert.equal(hub.publicProfile("naledi").handle, "naledi");
  assert.throws(() => hub.publicProfile("thando"), { code: "NOT_FOUND" });
  const sampleService = world.db.prepare("SELECT id FROM services WHERE creator_id = 'thando'").get().id;
  assert.throws(() => hub.publishedService("thando", String(sampleService)), { code: "NOT_FOUND" });
  // Demo mode (the default) still shows them, labelled as samples.
  assert.equal(createHub(world.db, world.store, world.vault).publicProfile("thando").sample, true);
});
