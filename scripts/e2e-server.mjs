// Starts a throwaway Rebook server for the browser tests: fresh data directory,
// fictional seed data, demo profiles on and AI off (so the template fallback is used).
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const dataDir = mkdtempSync(join(tmpdir(), "rebook-e2e-"));
const env = { ...process.env, DATA_DIR: dataDir, DEMO_MODE: "1", AI_DISABLED: process.env.AI_DISABLED ?? "1", PORT: process.env.PORT ?? "3200" };
const node = [process.execPath, "--experimental-transform-types", "--disable-warning=ExperimentalWarning"];

const seed = spawn(node[0], [...node.slice(1), "db/seeds/seed.mjs"], { env, stdio: "inherit" });
seed.on("exit", (code) => {
  if (code !== 0) process.exit(code ?? 1);
  const server = spawn(node[0], [...node.slice(1), "api/server.mjs"], { env, stdio: "inherit" });
  for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => server.kill(signal));
  server.on("exit", (status) => process.exit(status ?? 0));
});
