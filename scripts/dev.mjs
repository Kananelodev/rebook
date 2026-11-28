// One command for local development: the API (auto-restarts) and the Vite dev server.
// Seeds fictional demo data the first time. Open http://localhost:5173
import { spawn, spawnSync } from "node:child_process";
import { createServer } from "node:net";

const port = Number(process.env.PORT || 3000);
const free = await new Promise((resolve) => {
  const probe = createServer().once("error", () => resolve(false)).once("listening", () => probe.close(() => resolve(true)));
  probe.listen(port, "127.0.0.1");
});
if (!free) {
  console.error(`Port ${port} is already in use (perhaps an older Rebook server is still running).\n` +
    `Stop it, or pick another port: PORT=3001 npm run dev`);
  process.exit(1);
}

const nodeFlags = ["--experimental-transform-types", "--disable-warning=ExperimentalWarning"];
const seeded = spawnSync(process.execPath, [...nodeFlags, "db/seeds/seed.mjs"], { stdio: "inherit" });
if (seeded.status !== 0) process.exit(seeded.status ?? 1);

const env = { ...process.env, PORT: String(port) };
const children = [
  spawn(process.execPath, [...nodeFlags, "--watch", "api/server.mjs"], { stdio: "inherit", env }),
  spawn(process.execPath, ["node_modules/vite/bin/vite.js", "--config", "web/vite.config.ts"], { stdio: "inherit", env }),
];
const stop = () => {
  for (const child of children) child.kill();
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
for (const child of children) child.on("exit", stop);
