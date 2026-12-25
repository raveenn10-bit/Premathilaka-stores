// What an outsider can and cannot reach.
const BASE = process.env.BASE, PW = "a-long-test-password", bad = [], ok = (v, m) => { if (!v) bad.push(m); };
const raw = (m, p, body, h = {}) => fetch(`${BASE}${p}`, { method: m, redirect: "manual", headers: { "content-type": "application/json", origin: BASE, ...h }, body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body) });
const set = await raw("POST", "/api/auth/setup", { token: process.env.SETUP_TOKEN, name: "Owner", username: "owner", password: PW }), sc = set.headers.get("set-cookie"), ck = sc.split(";")[0];
ok(/HttpOnly/.test(sc) && /SameSite=Strict/.test(sc), `staff cookie: ${sc.replace(/=[^;]+/, "=…")}`);
// Every staff route refuses a visitor. The list is read from the source, so a new route is covered by itself.
import { readdirSync, readFileSync } from "node:fs";
const src = readdirSync("lib/server/routes").map((f) => readFileSync(`lib/server/routes/${f}`, "utf8")).join("\n"), routes = [...src.matchAll(/route\("([A-Z]+)", "([^"]+)", "([^"]+)"/g)].map((x) => x.slice(1));
const open = routes.filter((r) => r[2] === "public").map((r) => `${r[0]} ${r[1]}`).sort().join(), known = ["GET /auth/me", "GET /auth/setup", "GET /health", "GET /public/products", "GET /public/recommend", "GET /public/suggest", "POST /auth/login", "POST /auth/logout", "POST /auth/setup", "POST /auth/unlock", "POST /customer/login", "POST /customer/logout", "POST /public/cart", "POST /webhooks/paygo"].join();
ok(open === known, `public routes changed: ${open}`); ok(routes.length > 80, "routes were not found");
for (const [m, p, a] of routes) if (a !== "public") { const r = await raw(m, `/api${p.replace(/:\w+/g, "x")}`, m === "GET" ? undefined : {}); ok(r.status === 401, `${m} ${p} answers a visitor with ${r.status}`); }
ok((await raw("GET", "/api/auth/me")).status === 401, "me is open"); ok((await raw("POST", "/api/auth/logout", {}, { origin: "https://evil.example" })).status === 403, "another website can post");
ok((await raw("POST", "/api/auth/login", `{"username":"${"a".repeat(5_100_000)}"}`)).status === 413, "huge request accepted"); ok((await raw("POST", "/api/auth/login", "{broken")).status === 422, "broken JSON"); { const r = await raw("GET", "/api/products/%E0%A4%A", undefined, { cookie: ck }); ok([400, 404].includes(r.status), `bad address: ${r.status}`); }
for (const p of ["1234567890", "password12345", "aaaaaaaaaaaa", "Premathilaka2026"]) ok((await raw("POST", "/api/auth/password", { current: PW, next: p }, { cookie: ck })).status === 422, `weak password ${p}`);
for (const p of ["/", "/admin", "/login", "/account"]) { const h = (await raw("GET", p)).headers; for (const k of ["content-security-policy", "x-frame-options", "strict-transport-security", "x-content-type-options", "referrer-policy", "cross-origin-opener-policy"]) ok(h.get(k), `${p}: no ${k}`); if (p !== "/") ok(/noindex/.test(h.get("x-robots-tag") ?? "") && /no-store/.test(h.get("cache-control") ?? ""), `${p}: can be stored or indexed (${h.get("cache-control")})`); }
const wall = JSON.stringify(await (await raw("GET", "/api/public/products")).json()); ok(!/cost|supplier|retail_cents|qty|password|hash/.test(wall), "private fields in public products");
for (const p of ["/.env", "/.dev.vars", "/wrangler.json", "/.git/config", "/migrations/0001_core.sql", "/package.json"]) ok([404, 308, 307].includes((await raw("GET", p)).status), `${p} is served`);
// Guessing a password
let last = 0; for (let i = 0; i < 8; i++) last = (await raw("POST", "/api/auth/login", { username: "owner", password: `wrong-guess-${i}` })).status; ok(last === 429, "password guesses are not limited");
console.log(bad.length ? `PROBLEMS\n${bad.join("\n")}` : `security passed (${routes.length} routes)`); process.exit(bad.length ? 1 : 0);
