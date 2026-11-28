// Grades the demo photos into the Rebook print treatment (brand board: black-and-white
// portraits; muted colour for work), which also strips the "AI-generated" sheen:
// the uniform warm grade, blooming highlights and plastic-smooth skin.
//
//   npm run photos:grade
//
// Reads originals from db/rebook-demo-assets/source/ (never modified) and writes:
//   web/public/assets/avatars/<name>.jpg   black-and-white portraits (app avatars, Hub header)
//   db/rebook-demo-assets/portfolio/*.jpg  muted, grained portfolio work (seeded into the Vault)
//   web/public/photos/{hero,myths,studio}.jpg  landing page photo slots
import { mkdirSync, readdirSync } from "node:fs";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = fileURLToPath(new URL("../", import.meta.url));
const source = join(root, "db/rebook-demo-assets/source");

/** Deterministic film grain: centred on mid-grey so "overlay" leaves average tone unchanged. */
function grain(width, height, amount, seed) {
  const pixels = Buffer.alloc(width * height);
  let state = seed >>> 0 || 1;
  for (let index = 0; index < pixels.length; index++) {
    // Sum of two uniforms: a softer, more photographic distribution than flat noise.
    state = (state * 1664525 + 1013904223) >>> 0;
    const a = state / 2 ** 32;
    state = (state * 1664525 + 1013904223) >>> 0;
    const b = state / 2 ** 32;
    pixels[index] = Math.max(0, Math.min(255, Math.round(128 + (a + b - 1) * amount)));
  }
  return sharp(pixels, { raw: { width, height, channels: 1 } }).png().toBuffer();
}

const seedFor = (name) => [...name].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) >>> 0, 7);

/**
 * Black-and-white portrait: red-weighted mix (natural skin), S-curve, lifted "matte" blacks, grain.
 * `crop` is [left, top, size] as fractions of the source, for a tighter, less centred frame.
 */
async function portrait(input, output, { size = 640, crop = [0.06, 0.02, 0.88], grainAmount = 46 } = {}) {
  const meta = await sharp(input).metadata();
  const side = Math.round(Math.min(meta.width, meta.height) * crop[2]);
  const toned = await sharp(input)
    .extract({ left: Math.round(meta.width * crop[0]), top: Math.round(meta.height * crop[1]), width: side, height: side })
    .resize(size, size)
    .recomb([[0.5, 0.38, 0.12], [0.5, 0.38, 0.12], [0.5, 0.38, 0.12]])
    .grayscale()
    .linear(1.18, -18) // contrast
    .linear(0.9, 16) // matte: lift the blacks, soften the whites
    .toBuffer();
  await sharp(toned)
    .composite([{ input: await grain(size, size, grainAmount, seedFor(output)), blend: "overlay" }])
    .grayscale()
    .jpeg({ quality: 84, mozjpeg: true })
    .toFile(output);
}

/** Muted colour for portfolio work: less saturation, cooler, compressed highlights, light grain. */
async function work(input, output, { width = 1440 } = {}) {
  const graded = await sharp(input)
    .resize({ width, withoutEnlargement: true })
    .modulate({ saturation: 0.68 })
    .recomb([[0.92, 0.06, 0.02], [0.03, 0.95, 0.02], [0.02, 0.06, 1.02]]) // pull the orange cast
    .linear(0.9, 8) // compress highlights so lamps and sun stop blooming
    .toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = graded.info;
  await sharp(graded.data)
    .composite([{ input: await grain(w, h, 30, seedFor(output)), blend: "overlay" }])
    .jpeg({ quality: 84, mozjpeg: true })
    .toFile(output);
}

const out = (path) => {
  mkdirSync(join(root, path), { recursive: true });
  return (name) => join(root, path, name);
};
const avatarOut = out("web/public/assets/avatars");
const workOut = out("db/rebook-demo-assets/portfolio");
const slotOut = out("web/public/photos");

for (const file of readdirSync(join(source, "avatars")).filter((name) => name.endsWith(".jpg"))) {
  await portrait(join(source, "avatars", file), avatarOut(file));
}
for (const file of readdirSync(join(source, "portfolio")).filter((name) => name.endsWith(".jpg"))) {
  await work(join(source, "portfolio", file), workOut(file));
}

// Landing slots: portrait-framed arches (3:4) and one wide work tile.
// Hero: Naledi at the mic (3:4 crop of the studio scene, graded black-and-white).
await gradeArch(join(source, "portfolio/studio-session.jpg"), slotOut("hero.jpg"), { cx: 0.36, top: 0.0, h: 1 });
// Myths: Thando's portrait.
await gradeArch(join(source, "avatars/thando-mokoena.jpg"), slotOut("myths.jpg"), { cx: 0.5, top: 0.0, h: 1 });
// Tools tile: the night market, as work in muted colour.
await work(join(source, "portfolio/night-market.jpg"), slotOut("studio.jpg"), { width: 1200 });

/** A 3:4 black-and-white arch crop with grain. */
async function gradeArch(input, output, crop) {
  const meta = await sharp(input).metadata();
  const height = Math.round(meta.height * crop.h);
  const width = Math.min(meta.width, Math.round(height * 0.75));
  const left = Math.max(0, Math.min(meta.width - width, Math.round(meta.width * crop.cx - width / 2)));
  const outWidth = Math.min(900, width);
  const outHeight = Math.round(outWidth / 0.75);
  const toned = await sharp(input)
    .extract({ left, top: Math.round(meta.height * crop.top), width, height: Math.round(width / 0.75) > height ? height : Math.round(width / 0.75) })
    .resize(outWidth, outHeight, { fit: "cover", position: "top" })
    .recomb([[0.5, 0.38, 0.12], [0.5, 0.38, 0.12], [0.5, 0.38, 0.12]])
    .grayscale()
    .linear(1.18, -18)
    .linear(0.9, 16)
    .toBuffer();
  await sharp(toned)
    .composite([{ input: await grain(outWidth, outHeight, 46, seedFor(basename(output))), blend: "overlay" }])
    .grayscale()
    .jpeg({ quality: 84, mozjpeg: true })
    .toFile(output);
}

console.log("Graded demo photos: avatars, portfolio and landing slots.");
