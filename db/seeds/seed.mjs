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
import { createBookingStore } from "../../api/domains/marketplace/store.ts";
import { createJobs } from "../../api/domains/marketplace/jobs.ts";
import { createReviews } from "../../api/domains/marketplace/reviews.ts";
import { acceptBooking, approve, deliver, requestBooking } from "../../api/domains/marketplace/booking.ts";
import { createAcademy } from "../../api/domains/academy/academy.ts";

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
  { owner: "demo-thando", filename: "soweto-storefront", project: "Soweto small businesses", title: "Soweto takeaway at sunset", caption: "AI-generated storefront sample for the fictional demo." },
  { owner: "demo-thando", filename: "kota-product-shoot", project: "Soweto small businesses", title: "Kota product shoot", caption: "AI-generated food photography sample for the fictional demo." },
  { owner: "demo-naledi", filename: "podcast-recording", project: "Podcast production", title: "Podcast recording", caption: "AI-generated recording session for the fictional demo." },
  { owner: "demo-naledi", filename: "audio-editing", project: "Podcast production", title: "Audio editing", caption: "AI-generated post-production sample for the fictional demo." },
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

/** Add new demo samples and replace known published placeholders while preserving old originals. */
async function refreshDemoPhotos(db, store) {
  const accounts = createAccounts(db);
  const vault = createVault(db, store);
  const hub = createHub(db, store, vault);
  let changed = false;
  for (const entry of demoPortfolio) {
    if (!db.prepare("SELECT 1 FROM users WHERE id = ? AND is_demo = 1").get(entry.owner)) continue;
    const actor = accounts.loadActor(entry.owner);
    if (!entry.scene) {
      const filename = entry.filename + ".jpg";
      if (!vault.listForOwner(actor).some((asset) => asset.filename === filename && asset.sha256 === fingerprint(photoBytes(entry)))) {
        await addDemoPhoto(hub, vault, actor, entry);
        changed = true;
      }
      continue;
    }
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

/**
 * Fictional marketplace data for the demo: categories and provinces on the demo
 * Hubs, one open job from the car wash with Thando's application, and two
 * finished, reviewed jobs so ratings and track records show. Idempotent.
 */
function ensureDemoMarketplace(db, store) {
  let changed = false;
  const set = (sql, ...params) => { changed = db.prepare(sql).run(...params).changes > 0 || changed; };
  set("UPDATE creator_profiles SET category = 'photography', province = 'Gauteng' WHERE user_id = 'demo-thando' AND category = ''");
  set("UPDATE creator_profiles SET category = 'audio', province = 'KwaZulu-Natal' WHERE user_id = 'demo-naledi' AND category = ''");
  set("UPDATE services SET category = 'photography' WHERE creator_id = 'demo-thando' AND category = '' AND title LIKE '%photo%'");
  set("UPDATE services SET category = 'videography' WHERE creator_id = 'demo-thando' AND category = '' AND title LIKE '%video%'");
  set("UPDATE services SET category = 'audio' WHERE creator_id = 'demo-naledi' AND category = ''");

  const accounts = createAccounts(db);
  const vault = createVault(db, store);
  const bookings = createBookingStore(db);
  const reviews = createReviews(db);
  const jobs = createJobs(db, bookings, { isIdVerified: () => true, isBusinessVerified: () => true });
  const actor = (id) => accounts.loadActor(id);
  const inDays = (days) => new Date(Date.now() + days * 864e5).toISOString().slice(0, 10);

  if (!db.prepare("SELECT 1 FROM jobs WHERE business_id = 'demo-dlamini-car-wash'").get()) {
    const job = jobs.post(actor("demo-dlamini"), {
      title: "Photos for our new valet bay", category: "photography", province: "Gauteng", location: "Soweto",
      description: "We've opened a second wash bay with valet service. We need clean before-and-after photos " +
        "of cars and the team at work, for our Facebook page, WhatsApp status and a poster at the entrance.",
      budgetCents: 150000, deadline: inDays(21), deliverables: "12 edited photos, 4 of them sized for a poster",
      usageRights: "Social media, WhatsApp and in-store print, no time limit",
    });
    jobs.apply(actor("demo-thando"), job.id, {
      note: "I shoot at car washes and taxi ranks most weekends, so I know how to keep water off the lens and make " +
        "foam look good. I can come on a Saturday morning when you're busiest.",
      quoteCents: 140000,
    });
    changed = true;
  }

  // Two finished jobs (fictional), each approved and reviewed, so the demo shows a real track record.
  const finished = [
    { id: "demo-booking-naledi-1", creator: "demo-naledi", client: "demo-lerato", rating: 5,
      comment: "Naledi turned a noisy kitchen recording into something that sounds like a studio. Fast, clear and kind." },
    { id: "demo-booking-thando-1", creator: "demo-thando", client: "demo-dlamini", businessId: "demo-dlamini-car-wash", rating: 5,
      comment: "Our regulars recognised themselves in the photos. Thando arrived early and worked around customers." },
  ];
  for (const entry of finished) {
    if (bookings.get(entry.id)) continue;
    const service = db.prepare("SELECT * FROM services WHERE creator_id = ? AND published = 1 ORDER BY created_at LIMIT 1").get(entry.creator);
    if (!service) continue;
    const creator = actor(entry.creator);
    const requester = actor(entry.client);
    let booking = requestBooking({
      id: entry.id,
      offer: { id: String(service.id), creatorId: entry.creator, feeCents: Number(service.price_cents), currency: "ZAR",
        scope: String(service.title), usageRights: String(service.usage_rights) },
      ...(entry.businessId ? { businessId: entry.businessId } : {}),
      deadline: inDays(7),
      requirements: "Sample job for the demo.",
    }, requester);
    booking = acceptBooking(booking, creator);
    const file = vault.save(creator, "delivery-sample.txt", Buffer.from("Fictional sample delivery for the Rebook demo."),
      { project: String(service.title).slice(0, 120) }, { bookingId: entry.id });
    booking = deliver(booking, { id: `${entry.id}-delivery`, fileRef: file.id, note: "Final files" }, creator);
    booking = approve(booking, requester);
    bookings.save(booking, String(service.id));
    reviews.leave(requester, booking, { rating: entry.rating, comment: entry.comment });
    changed = true;
  }
  return changed;
}


/** Free sample courses (fictional instructors), with lesson text a learner can actually use. */
const demoCourses = [
  {
    id: "demo-course-phone-product", instructor: "demo-thando",
    title: "Product photos with your phone", category: "photography", level: "beginner",
    summary: "Shoot clean, bright product photos for a small business using only a phone, a window and things you already have at home.",
    taskTitle: "Photograph three products",
    taskBrief: "Choose three products from a local shop or your home. Shoot each one on a plain background next to a window, " +
      "using the steps from the lessons. Submit your three best photos together in one image or a zip file.",
    rubric: ["Soft, even light with no harsh shadows", "Sharp focus on the product", "Plain, uncluttered background", "Straight horizon and a tidy crop"],
    lessons: [
      ["Find your light", "The biggest difference between a snapshot and a product photo is light, and the best light is free: a window. " +
        "Put your table side-on to a window, not facing it, so the light falls across the product and shows its shape. " +
        "Avoid direct sun; if the sun shines straight in, hang a thin white curtain or baking paper over the glass to soften it. " +
        "Switch off the room lights, because mixing warm bulbs with daylight makes colours look muddy. Mid-morning and mid-afternoon usually give the softest light."],
      ["Clean backgrounds for next to nothing", "Clients want the product to be the only thing you notice. A white sheet, an A2 piece of card or a " +
        "clean wall all work. Curve the card from the table up the wall behind the product (a 'sweep') so there is no line where the table ends. " +
        "Put a second piece of white card on the side away from the window to bounce light back into the shadows. " +
        "Wipe the product, remove price stickers and check for dust: it shows more in a photo than in real life."],
      ["Steady, sharp, straight", "Most blurry phone photos are camera shake, not a bad camera. Lean the phone against a stack of books or use a cheap tripod, " +
        "and use the 3-second timer so your finger doesn't move the phone. Tap the screen on the product to focus, then slide the exposure " +
        "down a little if the white background looks grey-blown. Turn on the grid in your camera settings and keep the horizon level. " +
        "Don't use digital zoom: move closer instead."],
      ["Edit and deliver like a pro", "Keep edits light: straighten, crop, lift the brightness a touch and make whites white. " +
        "Free apps like Snapseed are enough. Crop a square version for Instagram and WhatsApp catalogues, and a tall 4:5 version for feeds. " +
        "Name files clearly (shop-product-01.jpg) and deliver them in one folder. Always keep your originals in your Rebook Vault, " +
        "so you have proof of your work if anyone copies it."],
    ],
  },
  {
    id: "demo-course-podcast-audio", instructor: "demo-naledi",
    title: "Podcast audio basics", category: "audio", level: "beginner",
    summary: "Record clear voices in an ordinary room, then clean, level and export an episode that sounds professional on any phone.",
    taskTitle: "Record and edit a 2-minute intro",
    taskBrief: "Record a 2-minute introduction for a podcast (yours or an imaginary one) in a room at home. Edit it using the steps " +
      "from the lessons and submit the finished MP3, plus a short note on what you changed.",
    rubric: ["Clear voice with little room echo", "Even volume from start to end", "No clicks, long silences or background hum", "Clean start and end"],
    lessons: [
      ["Your room is your studio", "Echo ruins more podcasts than cheap microphones. Record in the softest room you have: a bedroom with a bed, " +
        "curtains and a carpet beats an empty lounge. Hang a duvet behind you, sit facing into the room, and switch off fridges and fans. " +
        "Clap once: if you hear a ring afterwards, add more soft things."],
      ["Mic technique", "Keep the microphone a hand-width (about 15 cm) from your mouth and slightly to the side, so 'p' and 'b' sounds don't pop. " +
        "Keep that distance the whole time; moving closer and further away makes your volume jump. Record a 10-second test, listen on headphones, " +
        "and set the level so your loudest laugh doesn't hit the top of the meter. A phone with earphones that have a mic is a fine start."],
      ["Clean and level", "In a free editor like Audacity: cut the mistakes and long pauses, then use noise reduction lightly (too much makes voices " +
        "sound underwater). Apply a gentle compressor so quiet and loud parts sit closer together, then normalise. " +
        "Aim for about -16 LUFS for podcasts; Audacity's Loudness Normalization can do this in one step."],
      ["Export and deliver", "Export a 128 kbps mono MP3 for speech, or stereo if there's music. Add a second of silence at the start and the end, " +
        "and fade any music in and out. Name the file with the show, episode number and title. Keep your session files and the WAV master in your Vault: " +
        "clients often ask for changes weeks later."],
    ],
  },
];

/**
 * Sample Academy content: two published courses and a fictional learner (Sizwe)
 * whose practical task is waiting for Thando's feedback. Idempotent.
 */
function ensureDemoAcademy(db, store) {
  let changed = false;
  const now = new Date().toISOString();
  if (!db.prepare("SELECT 1 FROM users WHERE id = 'demo-sizwe'").get()) {
    db.prepare("INSERT INTO users (id, display_name, roles, is_demo, created_at) VALUES ('demo-sizwe', 'Sizwe Ndlovu', '[\"learner\",\"creator\"]', 1, ?)").run(now);
    changed = true;
  }
  const accounts = createAccounts(db);
  const vault = createVault(db, store);
  const academy = createAcademy(db, vault, { isIdVerified: () => true });
  const admin = accounts.loadActor("demo-admin");
  for (const entry of demoCourses) {
    if (db.prepare("SELECT 1 FROM courses WHERE id = ?").get(entry.id) || !admin) continue;
    if (!db.prepare("SELECT 1 FROM users WHERE id = ?").get(entry.instructor)) continue;
    db.prepare(`INSERT INTO courses (id, instructor_id, title, category, level, summary, task_title, task_brief, rubric, sample, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`).run(entry.id, entry.instructor, entry.title, entry.category, entry.level, entry.summary,
      entry.taskTitle, entry.taskBrief, JSON.stringify(entry.rubric), now, now);
    entry.lessons.forEach(([title, body], index) => {
      db.prepare("INSERT INTO lessons (id, course_id, position, title, body, media_url) VALUES (?, ?, ?, ?, ?, '')")
        .run(`${entry.id}-l${index + 1}`, entry.id, index, title, body);
    });
    const instructor = accounts.loadActor(entry.instructor);
    academy.submitForReview(instructor, entry.id, true);
    academy.decide(admin, entry.id, { decision: "approved", note: "Sample course for the demo." });
    changed = true;
  }
  const sizwe = accounts.loadActor("demo-sizwe");
  const course = "demo-course-phone-product";
  if (sizwe && db.prepare("SELECT 1 FROM courses WHERE id = ? AND status = 'published'").get(course)
    && !db.prepare("SELECT 1 FROM enrolments WHERE course_id = ? AND learner_id = 'demo-sizwe'").get(course)) {
    const { lessons } = academy.enrol(sizwe, course);
    for (const lesson of lessons) academy.completeLesson(sizwe, course, lesson.id);
    const shots = scenePng({ width: 480, height: 320, sky: [[244, 242, 236], [226, 222, 212]], ground: [214, 206, 190], sun: [255, 252, 240] });
    academy.submitTask(sizwe, course, "three-products.png", shots, "Shot next to my bedroom window with a white sheet. Fictional demo submission.");
    changed = true;
  }
  return changed;
}

export async function seed(db, store) {
  if (db.prepare("SELECT 1 FROM users WHERE id = 'demo-thando'").get()) {
    const trustChanged = ensureDemoTrust(db);
    const marketChanged = ensureDemoMarketplace(db, store);
    const academyChanged = ensureDemoAcademy(db, store);
    if (academyChanged) ensureDemoTrust(db); // contact details for the new demo learner
    return (await refreshDemoPhotos(db, store)) || trustChanged || marketChanged || academyChanged;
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
  ensureDemoMarketplace(db, store);
  ensureDemoAcademy(db, store);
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
