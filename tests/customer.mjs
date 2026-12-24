// Points and PIN: staff change them in the admin, the customer changes the PIN on the website.
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? "playwright");
const BASE = process.env.BASE, bad = [], ok = (v, m) => { if (!v) bad.push(m); };
const call = async (m, p, body, ck = "") => { const r = await fetch(`${BASE}/api${p}`, { method: m, headers: { "content-type": "application/json", origin: BASE, cookie: ck, "x-branch-id": "br_1" }, body: body && JSON.stringify(body) }); return { s: r.status, ck: r.headers.get("set-cookie")?.split(";")[0], d: await r.json().catch(() => null) }; };
const O = (await call("POST", "/auth/setup", { token: process.env.SETUP_TOKEN, name: "Owner", username: "owner", password: "a-long-test-password" })).ck;
const id = (await call("POST", "/customers", { mobile: "0771234567", name: "Nimal Test" }, O)).d.id;
const pts = (b) => call("POST", `/customers/${id}/points`, { reason: "test reason", idempotency_key: crypto.randomUUID(), ...b }, O);
const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" }), p = await c.newPage(); p.setDefaultTimeout(15000); p.on("pageerror", (e) => bad.push(`script error: ${e.message}`));
const shot = async (n) => process.env.SHOTS && (await p.waitForTimeout(700), 1) && p.screenshot({ path: `${process.env.SHOTS}/${n}.jpg`, type: "jpeg", quality: 80 }), dlg = p.locator("[role=dialog]").last();
await c.addCookies([{ name: O.split("=")[0], value: O.slice(O.indexOf("=") + 1), url: BASE }]);
await p.goto(`${BASE}/admin/customers`, { waitUntil: "networkidle" }); await p.getByText("Nimal Test").first().click();
const points = async (dir, n) => { await dlg.getByText("Edit points", { exact: true }).click(); await dlg.getByLabel("Change").selectOption({ label: dir }); await dlg.getByLabel("Points").fill(String(n)); await dlg.getByLabel("Reason").fill("Counted again"); if (dir.startsWith("Set")) await shot("points"); await dlg.getByRole("button", { name: "Save" }).click(); await dlg.getByText("Edit points", { exact: true }).waitFor(); await p.waitForTimeout(300); };
const bal = async () => (await call("GET", `/customers/${id}`, null, O)).d.points_balance;
await points("Add points", 120); ok((await bal()) === 120, "add"); await points("Remove points", 20); ok((await bal()) === 100, "remove"); await points("Set the new balance", 250); ok((await bal()) === 250, "set");
await dlg.getByText("Set PIN").click(); await dlg.getByLabel("New 6-digit PIN").fill("111222"); await dlg.getByLabel("Type it again").fill("111223"); await dlg.getByRole("button", { name: "Save" }).click(); await dlg.getByText("The two PINs are not the same").waitFor(); await dlg.getByLabel("Type it again").fill("111222"); await dlg.getByRole("button", { name: "Save" }).click(); await dlg.getByText("Change PIN").waitFor(); await shot("customer");
// Server rules
ok((await pts({ set_to: 10, from: 999 })).s === 409, "old balance accepted"); ok((await pts({ set_to: 250 })).s >= 400, "no change accepted"); ok((await pts({ points: -9999 })).s === 409, "balance can go below zero"); ok((await pts({})).s >= 400, "empty change accepted"); ok((await bal()) === 250, "refused changes moved the balance");
const led = (await call("GET", `/customers/${id}`, null, O)).d.ledger; ok(led.length === 3 && led.reduce((a, l) => a + l.points, 0) === 250, "history does not add up");
const other = await call("POST", "/customer/login", { mobile: "0771234567", pin: "111222" }); ok(other.s === 200, "customer cannot sign in with the PIN staff set");
ok((await call("POST", "/customer/pin", { current: "111222", pin: "333444" })).s === 401, "PIN can be changed without signing in");
// Customer, on the website in Sinhala
await c.addCookies([{ name: "lang", value: "si", url: BASE }]); await p.goto(`${BASE}/account`, { waitUntil: "networkidle" }); await p.fill("[name=mobile]", "0771234567"); await p.fill("[name=pin]", "111222"); await p.locator("main form button[type=submit]").click();
await p.getByRole("button", { name: "PIN අංකය වෙනස් කරන්න" }).click(); const form = async (a, n, m) => { await p.fill("[name=current]", a); await p.fill("[name=pin]", n); await p.fill("[name=again]", m); await p.locator("main form button[type=submit]").click(); };
await form("111222", "555666", "555667"); await p.getByText("අලුත් PIN අංක දෙක සමාන නැහැ").waitFor(); await shot("pin-form"); await form("999999", "555666", "555666"); await p.getByText("දැන් තියෙන PIN අංකය වැරදියි").waitFor(); await form("111222", "555666", "555666"); await p.getByText("PIN අංකය වෙනස් කළා").waitFor(); await p.locator("[role=status]").scrollIntoViewIfNeeded(); await shot("pin-saved");
ok((await p.evaluate(() => document.documentElement.scrollWidth - innerWidth)) <= 0, "account page scrolls sideways"); await p.reload({ waitUntil: "networkidle" }); ok(!(await p.locator("[name=mobile]").count()), "this phone was signed out");
ok((await call("GET", "/customer/me", null, other.ck)).s === 401, "other phone still signed in"); ok((await call("POST", "/customer/login", { mobile: "0771234567", pin: "111222" })).s === 401, "old PIN still works"); ok((await call("POST", "/customer/login", { mobile: "0771234567", pin: "555666" })).s === 200, "new PIN refused");
await b.close(); console.log(bad.length ? `PROBLEMS\n${bad.join("\n")}` : "customer passed"); process.exit(bad.length ? 1 : 0);
