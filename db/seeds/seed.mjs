// Seeds fictional demo data. Safe to re-run: it skips if the demo profiles exist.
//   npm run db:seed        add the demo data if missing
//   npm run db:reset       delete the local database and uploads, then seed again
import { readFileSync, rmSync } from "node:fs";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import { crc32, deflateSync } from "node:zlib";
import { loadConfig } from "../../api/config.mjs";
import { openDb, transaction } from "../../api/adapters/db.ts";
import { createDiskStore } from "../../api/adapters/storage.ts";
import { createAccounts } from "../../api/domains/accounts/accounts.ts";
import { createVault } from "../../api/domains/vault/vault.ts";
import { createHub } from "../../api/domains/creators/hub.ts";

/** Previous placeholder generator, retained to identify old synthetic demo assets by hash. */
export function scenePng({ width = 960, height = 640, sky, ground, sun }) {
  const rows = [];
  const horizon = Math.round(height * 0.62);
  const [sunX, sunY, sunR] = [width * 0.72, height * 0.34, height * 0.13];
  for (let y = 0; y < height; y++) {
    const row = Buffer.alloc(1 + width * 3);
    for (let x = 0; x < width; x++) {
      const t = y / horizon;
      let color = y < horizon
        ? sky[0].map((c, i) => Math.round(c + (sky[1][i] - c) * t))
        : ground.map((c) => Math.round(c * (1 - 0.25 * ((y - horizon) / (height - horizon)))));
      if (Math.hypot(x - sunX, y - sunY) < sunR && y < horizon) color = sun;
      // Simple building silhouettes on the horizon
      const block = Math.floor(x / 80);
      const top = horizon - 40 - ((block * 37) % 90);
      if (y >= top && y < horizon && block % 3 !== 1) color = color.map((c) => Math.round(c * 0.45));
      row.set(color, 1 + x * 3);
    }
    rows.push(row);
  }
  const chunk = (type, data) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8); // 8-bit RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", header), chunk("IDAT", deflateSync(Buffer.concat(rows))), chunk("IEND", Buffer.alloc(0)),
  ]);
}

const people = [
  { id: "demo-thando", name: "Thando Mokoena", roles: ["learner", "creator"] },
  { id: "demo-naledi", name: "Naledi Khumalo", roles: ["creator"] },
  { id: "demo-dlamini", name: "Sipho Dlamini", roles: ["manager"], business: ["demo-dlamini-car-wash", "Dlamini Car Wash", "manager"] },
  { id: "demo-cashier", name: "Car wash cashier", roles: ["cashier"], business: ["demo-dlamini-car-wash", "Dlamini Car Wash", "cashier"] },
  { id: "demo-lerato", name: "Lerato Nkosi", roles: ["client"] },
  { id: "demo-other-cashier", name: "Other shop cashier", roles: ["cashier"], business: ["demo-other-business", "Kasi Corner Shop", "cashier"] },
  { id: "demo-admin", name: "Rebook admin (demo)", roles: ["admin"] },
];

const demoPortfolio = [
  { owner: "demo-thando", filename: "golden-hour-storefront", project: "Johannesburg storefronts", version: "final", title: "Golden hour storefronts", caption: "AI-generated Johannesburg street scene for the fictional demo.", scene: { sky: [[255, 183, 94], [255, 236, 200]], ground: [64, 84, 76], sun: [255, 246, 214] } },
  { owner: "demo-thando", filename: "night-market", project: "Night market series", version: "v2", title: "Night market", caption: "AI-generated low-light market scene for the fictional demo.", scene: { sky: [[24, 32, 74], [92, 72, 140]], ground: [30, 34, 40], sun: [245, 245, 220] } },
  { owner: "demo-naledi", filename: "studio-session", project: "Studio sessions", title: "Studio sessions", caption: "AI-generated podcast recording scene for the fictional demo.", scene: { sky: [[46, 104, 98], [168, 214, 196]], ground: [52, 46, 60], sun: [255, 214, 120] } },
];
const photoBytes = (entry) => readFileSync(new URL("../rebook-demo-assets/portfolio/" + entry.filename + ".jpg", import.meta.url));
const fingerprint = (content) => createHash("sha256").update(content).digest("hex");

async function addDemoPhoto(hub, vault, actor, entry) {
  const content = photoBytes(entry);
  const filename = entry.filename + ".jpg";
  const hash = fingerprint(content);
  const existing = vault.listForOwner(actor).find((asset) => asset.filename === filename && asset.sha256 === hash);
  const asset = existing ?? vault.save(actor, filename, content, { project: entry.project, version: entry.version });
  const item = hub.ownView(actor).items.find((item) => item.vaultAssetId === asset.id);
  if (!item) await hub.addItem(actor, { vaultAssetId: asset.id, title: entry.title, caption: entry.caption, permissionConfirmed: true });
  return !item || item.published;
}

/** Only known published demo placeholders are replaced. Old originals remain in the Vault. */
async function refreshDemoPhotos(db, store) {
  const accounts = createAccounts(db);
  const vault = createVault(db, store);
  const hub = createHub(db, store, vault);
  let changed = false;
  for (const entry of demoPortfolio) {
    if (!db.prepare("SELECT 1 FROM users WHERE id = ? AND is_demo = 1").get(entry.owner)) continue;
    const actor = accounts.loadActor(entry.owner);
    const oldCandidates = vault.listForOwner(actor).filter((asset) => asset.filename === entry.filename + ".png");
    if (!oldCandidates.length) continue;
    const oldHash = fingerprint(scenePng(entry.scene));
    const oldAsset = oldCandidates.find((asset) => asset.sha256 === oldHash);
    const old = oldAsset && hub.ownView(actor).items.find((item) => item.vaultAssetId === oldAsset.id && item.published);
    if (!old) continue;
    if (await addDemoPhoto(hub, vault, actor, entry)) {
      hub.unpublishItem(actor, old.id);
      changed = true;
    }
  }
  return changed;
}

/**
 * Fictional trust records for the demo: contact details verified for everyone,
 * ID verified for the creators and the client, the car wash business verified,
 * and a demo admin. Idempotent, so it also upgrades databases seeded earlier.
 */
function ensureDemoTrust(db) {
  const now = new Date().toISOString();
  let changed = false;
  if (!db.prepare("SELECT 1 FROM users WHERE id = 'demo-admin'").get()) {
    db.prepare("INSERT INTO users (id, display_name, roles, is_demo, created_at) VALUES ('demo-admin', 'Rebook admin (demo)', '[\"admin\"]', 1, ?)").run(now);
    changed = true;
  }
  changed = db.prepare(`UPDATE users SET email_verified_at = COALESCE(email_verified_at, ?), phone_verified_at = COALESCE(phone_verified_at, ?)
    WHERE is_demo = 1 AND (email_verified_at IS NULL OR phone_verified_at IS NULL)`).run(now, now).changes > 0 || changed;
  const approve = (kind, userId, businessId, details) => {
    const exists = db.prepare("SELECT 1 FROM verifications WHERE kind = ? AND user_id = ? AND status = 'approved'").get(kind, userId);
    if (exists) return;
    db.prepare(`INSERT INTO verifications (id, kind, user_id, business_id, status, details, consent_at, created_at, submitted_at,
      decided_at, decided_by, document_hashes) VALUES (?, ?, ?, ?, 'approved', ?, ?, ?, ?, ?, 'demo-admin', '{}')`)
      .run(`demo-${kind}-${userId}`, kind, userId, businessId, JSON.stringify({ ...details, sample: true }), now, now, now, now);
    changed = true;
  };
  approve("person", "demo-thando", null, { legalName: "Thando Mokoena (fictional)", idNumberMasked: "•••••••••0083" });
  approve("person", "demo-naledi", null, { legalName: "Naledi Khumalo (fictional)", idNumberMasked: "•••••••••0089" });
  approve("person", "demo-lerato", null, { legalName: "Lerato Nkosi (fictional)", idNumberMasked: "•••••••••0081" });
  approve("person", "demo-dlamini", null, { legalName: "Sipho Dlamini (fictional)", idNumberMasked: "•••••••••0087" });
  approve("business", "demo-dlamini", "demo-dlamini-car-wash", { registeredName: "Dlamini Car Wash (fictional)", registrationNumber: "2021/000000/07" });
  return changed;
}

export async function seed(db, store) {
  if (db.prepare("SELECT 1 FROM users WHERE id = 'demo-thando'").get()) {
    const trustChanged = ensureDemoTrust(db);
    return (await refreshDemoPhotos(db, store)) || trustChanged;
  }
  const created = new Date().toISOString();
  transaction(db, () => {
    for (const [index, person] of people.entries()) {
      db.prepare("INSERT INTO users (id, display_name, roles, is_demo, created_at) VALUES (?, ?, ?, 1, ?)")
        .run(person.id, person.name, JSON.stringify(person.roles), new Date(Date.parse(created) + index).toISOString());
      if (person.business) {
        const [businessId, businessName, role] = person.business;
        db.prepare("INSERT OR IGNORE INTO businesses (id, name, created_at) VALUES (?, ?, ?)").run(businessId, businessName, created);
        db.prepare("INSERT INTO memberships (user_id, business_id, role) VALUES (?, ?, ?)").run(person.id, businessId, role);
      }
    }
  });

  const accounts = createAccounts(db);
  const vault = createVault(db, store);
  const hub = createHub(db, store, vault);
  const thando = accounts.loadActor("demo-thando");
  const naledi = accounts.loadActor("demo-naledi");

  hub.saveProfile(thando, {
    handle: "thando-visuals", displayName: "Thando Mokoena", discipline: "Photographer & short-form video",
    location: "Soweto, Johannesburg",
    bio: "I photograph small businesses the way their regulars see them: busy, warm and proud. " +
      "Product shots, storefronts and vertical video for social media.",
    links: [{ label: "Portfolio PDF", url: "https://example.com/thando-portfolio" }],
  });
  for (const entry of demoPortfolio.filter((item) => item.owner === thando.userId)) {
    await addDemoPhoto(hub, vault, thando, entry);
  }
  hub.addService(thando, {
    title: "Small business photo shoot", priceCents: 50000, turnaroundDays: 5,
    description: "A 2-hour shoot at your premises: storefront, team and products.",
    deliverables: "10 edited photos (landscape and vertical)", usageRights: "Your website and social media pages, no time limit",
    published: true,
  });
  hub.addService(thando, {
    title: "Vertical promo video", priceCents: 120000, turnaroundDays: 7,
    description: "A 30-second vertical video for TikTok, Reels and Shorts, with captions.",
    deliverables: "One 30-second 9:16 video plus 3 cut-downs", usageRights: "Social media and in-store screens, 12 months",
    published: true,
  });
  hub.setProfilePublished(thando, true);

  hub.saveProfile(naledi, {
    handle: "naledi-sound", displayName: "Naledi Khumalo", discipline: "Podcast producer & audio editor",
    location: "Durban", bio: "Podcasts, voice-overs and jingles for brands that want to be heard.", links: [],
  });
  for (const entry of demoPortfolio.filter((item) => item.owner === naledi.userId)) {
    await addDemoPhoto(hub, vault, naledi, entry);
  }
  hub.addService(naledi, {
    title: "Podcast episode edit", priceCents: 80000, turnaroundDays: 4,
    description: "Clean-up, levelling, intro and outro for one episode up to 45 minutes.",
    deliverables: "Mastered MP3 and WAV, plus a 60-second audiogram", usageRights: "Podcast platforms and social media",
    published: true,
  });
  hub.setProfilePublished(naledi, true);
  ensureDemoTrust(db);
  return true;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const config = loadConfig();
  if (process.argv.includes("--reset")) {
    rmSync(config.dbFile, { force: true });
    rmSync(config.dbFile + "-wal", { force: true });
    rmSync(config.dbFile + "-shm", { force: true });
    rmSync(config.uploadsDir, { recursive: true, force: true });
    console.log(`Deleted the local database and uploads in ${config.dataDir}`);
  }
  const db = openDb(config.dbFile);
  const added = await seed(db, createDiskStore(config.uploadsDir));
  console.log(added ? "Seeded or refreshed fictional demo data." : "Demo data already present; nothing to do.");
  db.close();
}
