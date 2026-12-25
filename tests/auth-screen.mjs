// The animated sign-in and PIN screens: fields, errors, keyboard, sizes, and less motion.
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? "playwright");
const BASE = process.env.BASE, PW = "a-long-test-password", bad = [], ok = (v, m) => { if (!v) bad.push(m); };
await fetch(`${BASE}/api/auth/setup`, { method: "POST", headers: { "content-type": "application/json", origin: BASE }, body: JSON.stringify({ token: process.env.SETUP_TOKEN, name: "Owner", username: "owner", password: PW }) });
const b = await chromium.launch();
for (const [w, h, calm] of [[360, 740], [390, 844, true], [820, 1180], [1440, 900]]) {
  const c = await b.newContext({ viewport: { width: w, height: h }, serviceWorkers: "block", reducedMotion: calm ? "reduce" : "no-preference" }), p = await c.newPage(); p.setDefaultTimeout(15000); p.on("pageerror", (e) => bad.push(`${w}: script error ${e.message}`));
  const fits = async (n) => ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${w}: ${n} scrolls sideways`), alert = p.locator("[role=alert]");
  await p.goto(`${BASE}/login?next=https://evil.example/`, { waitUntil: "networkidle" }); await p.waitForTimeout(calm ? 100 : 2200); await fits("sign-in"); ok(await p.getByRole("heading", { name: "Welcome back" }).isVisible(), `${w}: no heading`); ok((await p.locator("[data-band]").evaluateAll((l) => l.every((e) => (e.getAttribute("d") ?? "").length > 20))), `${w}: waves are not drawn`);
  const d = () => p.locator("[data-band]").nth(2).getAttribute("d"), one = await d(); await p.waitForTimeout(400); ok(((await d()) === one) === !!calm, `${w}: waves ${calm ? "move under reduced motion" : "stand still"}`);
  const pass = p.getByLabel("Password", { exact: true }); await p.getByLabel("Username").fill("owner"); await pass.fill("wrong-password"); await p.getByRole("button", { name: "Show password" }).click(); ok((await pass.getAttribute("type")) === "text", `${w}: password is not shown`); await p.getByRole("button", { name: "Hide password" }).click(); ok((await pass.getAttribute("type")) === "password", `${w}: password stays shown`);
  await pass.press("Enter"); await alert.getByText("not correct").waitFor(); await pass.fill(PW); await pass.press("Enter");
  if (w === 360) { await p.getByText("New 4-digit PIN").waitFor(); await p.keyboard.type("2580"); await p.getByText("Type it again").waitFor(); await p.keyboard.type("2580"); }
  await p.waitForURL(`${BASE}/admin`); await p.getByRole("button", { name: "Lock", exact: true }).first().click(); await p.getByText("Enter your PIN").waitFor(); await p.waitForTimeout(calm ? 100 : 1500); await fits("PIN screen");
  ok((await p.locator(".auth-key").evaluateAll((l) => l.length === 11 && l.every((e) => e.offsetWidth >= 48 && e.offsetHeight >= 48))), `${w}: keys are small`); await p.keyboard.type("13"); await p.keyboard.press("Backspace"); ok((await p.getByRole("status").first().getAttribute("aria-label")) === "1 of 4 digits", `${w}: backspace`); ok(!(await p.locator("[data-sheet]").innerText()).includes("13"), `${w}: the PIN is shown`);
  await p.keyboard.type("357"); await alert.getByText("tries left").waitFor(); await p.keyboard.type("2580"); await p.getByRole("button", { name: "Lock", exact: true }).first().waitFor(); await p.waitForTimeout(700); ok(!(await p.locator(".auth-veil").count()), `${w}: the veil stays`); await c.close();
}
await b.close(); console.log(bad.length ? `PROBLEMS\n${bad.join("\n")}` : "sign-in screens passed"); process.exit(bad.length ? 1 : 0);
