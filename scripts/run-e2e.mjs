// Builds nothing: run `npm run build` first. Starts the production bundle on a throwaway database and runs the API tests against it.
import { spawn, spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const state = mkdtempSync(join(tmpdir(), "ps-e2e-")), port = process.env.PORT ?? "8799";
const token = "e2e-only-setup-token-000000000000", secret = "e2e-only-webhook-secret";
const bin = (n) => join("node_modules", ".bin", n);
const m = spawnSync(bin("wrangler"), ["d1", "migrations", "apply", "DB", "--local", "--persist-to", state], { encoding: "utf8", env: { ...process.env, CI: "1" } });
if (m.status !== 0) { console.error(m.stdout, m.stderr); process.exit(1); }
const srv = spawn(bin("wrangler"), ["dev", "--config", "dist/server/wrangler.json", "--persist-to", state, "--port", port, "--var", `SETUP_TOKEN:${token}`, "--var", `PAYGO_WEBHOOK_SECRET:${secret}`], { stdio: ["ignore", "pipe", "pipe"], detached: true });
let log = "";
srv.stdout.on("data", (d) => (log += d)); srv.stderr.on("data", (d) => (log += d));
const base = `http://localhost:${port}`;
let code = 1;
try {
  let up = false;
  for (let i = 0; i < 60 && !up; i++) { await new Promise((r) => setTimeout(r, 1000)); up = await fetch(`${base}/api/health`).then((r) => r.ok, () => false); }
  if (!up) throw new Error(`Server did not start\n${log.slice(-3000)}`);
  const files = process.argv.slice(2).length ? process.argv.slice(2) : ["tests/api.test.ts"];
  for (const f of files) {
    const t = spawn(process.execPath, f.endsWith(".mjs") ? [f] : ["--test", f], { stdio: "inherit", env: { ...process.env, BASE: base, SETUP_TOKEN: token, WEBHOOK_SECRET: secret } });
    code = await new Promise((r) => t.on("exit", (c) => r(c ?? 1)));
    if (code) break;
  }
  const errs = log.split("\n").filter((l) => l.includes("api_error"));
  if (errs.length) { console.error("Unhandled API errors:\n" + log.slice(-4000)); code = 1; }
} catch (e) { console.error(e); }
finally { try { process.kill(-srv.pid); } catch { /* already stopped */ } setTimeout(() => { rmSync(state, { recursive: true, force: true }); process.exit(code); }, 500); }
