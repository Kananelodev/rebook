import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const repoRoot = fileURLToPath(new URL("../", import.meta.url));

if (existsSync(resolve(repoRoot, ".env"))) process.loadEnvFile(resolve(repoRoot, ".env"));

const flag = (name, fallback = false) => {
  const value = process.env[name];
  if (value === undefined || value === "") return fallback;
  return ["1", "true", "yes", "on"].includes(value.toLowerCase());
};

/** Runtime settings, read once from the environment (and an optional .env file). */
export function loadConfig(overrides = {}) {
  const production = process.env.NODE_ENV === "production";
  const dataDir = resolve(repoRoot, process.env.DATA_DIR || "data");
  return {
    production,
    creatorReviewEnabled: flag("CREATOR_REVIEW_ENABLED"),
    reviewerIds: (process.env.CREATOR_REVIEWER_IDS || "").split(",").map((id) => id.trim()).filter(Boolean),
    googleClientId: process.env.GOOGLE_CLIENT_ID?.trim() || "",
    port: Number(process.env.PORT || 3000),
    host: process.env.HOST || (production ? "0.0.0.0" : "127.0.0.1"),
    dataDir,
    dbFile: resolve(dataDir, "rebook.sqlite"),
    uploadsDir: resolve(dataDir, "uploads"),
    webDist: resolve(repoRoot, "web/dist"),
    // The seeded fictional profiles can be picked without a password only in demo mode.
    adminIds: (process.env.REBOOK_ADMIN_IDS || "").split(",").map((id) => id.trim()).filter(Boolean),
    demoMode: flag("DEMO_MODE", !production),
    // Behind Vercel/Render, the visitor's address is the first X-Forwarded-For entry.
    trustProxy: flag("TRUST_PROXY"),
    // Load the fictional demo data on start (safe to repeat). Defaults to on in demo mode.
    seedOnStart: flag("SEED_ON_START", flag("DEMO_MODE", !production)),
    studioDraftsPerHour: Number(process.env.STUDIO_DRAFTS_PER_HOUR || 20),
    matchesPerHour: Number(process.env.MATCHES_PER_HOUR || 30),
    ai: {
      disabled: flag("AI_DISABLED"),
      apiKey: process.env.GEMINI_API_KEY || "",
      model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
      fallbackModels: (process.env.GEMINI_FALLBACK_MODELS ?? "gemini-3.1-flash-lite,gemini-3.8-flash")
        .split(",").map((name) => name.trim()).filter(Boolean),
      timeoutMs: Number(process.env.AI_TIMEOUT_MS || 20000),
    },
    ...overrides,
  };
}
