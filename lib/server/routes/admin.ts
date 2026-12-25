import { z } from "zod";
import { can, checkPassword, clearLimit, cookie, createSession, hashSecret, lock, needUser, rateLimit, readCookie, rolesList, sameBytes, sha256, STAFF_COOKIE, unlock, verifySecret } from "../auth";
import { all, bindings, first, insert, insertMany, now, run, setting, stmt, today, tx, uid, update, type Row } from "../db";
import { putMedia } from "../media";
import { AppError, bad, conflict, notFound } from "../error";
import { zBool, json, marks, route, zCents, zDate, zId, zKey, zOpt } from "../http";
import { readImage } from "./catalog";
import { cashMove, openSession } from "./sales";

const COMMON = /^(password|premathilaka|qwerty|admin|welcome|iloveyou|letmein|abc123|srilanka)[\d!@#$.\-_]*$/i;
const zPass = z.string().min(10, "Use at least 10 characters").max(200).refine((p) => !COMMON.test(p) && !/^\d+$/.test(p) && new Set(p).size > 4, "This password is too easy to guess. Mix words and numbers.");
const zUser = z.string().trim().toLowerCase().regex(/^[a-z0-9._-]{3,40}$/, "Use 3-40 letters, numbers, dots or dashes");
const zQuick = z.string().regex(/^\d{4}$/, "PIN must be 4 digits").refine((p) => !/^(\d)\1{3}$/.test(p) && !"01234567890".includes(p) && !"09876543210".includes(p), "Choose a PIN that is harder to guess");
const secure = (u: URL) => u.protocol === "https:";
const E164 = z.string().trim().regex(/^\+?[\d ]{7,20}$/, "Enter a phone number").nullish().or(z.literal("")).transform((v) => v || null);

const SETTINGS: Record<string, { perm: string; schema: z.ZodType }> = {
  business: { perm: "settings.manage", schema: z.object({ name: z.string().trim().min(1).max(100), name_si: zOpt(100), address: zOpt(200), phone: E164, whatsapp: E164, facebook: z.url({ protocol: /^https$/ }).nullish().or(z.literal("")), logo_key: zOpt(200) }) },
  receipt: { perm: "settings.manage", schema: z.object({ size: z.enum(["58mm", "80mm", "A4"]), language: z.enum(["en", "si", "both"]), tagline: z.string().max(80), footer: z.string().max(300), footer_si: z.string().max(300), show_loyalty: zBool, show_logo: zBool, show_discounts: zBool, show_payments: zBool }) },
  tax: { perm: "settings.manage", schema: z.object({ enabled: zBool, label: z.string().max(30), registration_no: z.string().max(60), rate_bp: z.number().int().min(0).max(10000) }) },
  pos: { perm: "settings.manage", schema: z.object({ max_cashier_discount_pct: z.number().min(0).max(100), block_expired: zBool, expiry_alert_days: z.number().int().min(1).max(365) }) },
  website: { perm: "website.manage", schema: z.object({ about: z.string().max(4000), about_si: z.string().max(4000), ordering_enabled: zBool, pickup_enabled: zBool.default(true), delivery_enabled: zBool.default(false), showcase_enabled: zBool.default(true), delivery_note: z.string().max(300).default(""), delivery_note_si: z.string().max(300).default("") }) },
};

export const adminRoutes = [
  route("GET", "/auth/setup", "public", async () => ({ needed: !(await first("SELECT 1 FROM users LIMIT 1")), configured: (bindings().SETUP_TOKEN?.length ?? 0) >= 24 })),
  route("POST", "/auth/setup", "public", z.object({ token: z.string().max(200), name: z.string().trim().min(1).max(80), username: zUser, password: zPass }), async (c) => {
    await rateLimit(`setup:${c.ip}`, 5, 900);
    const t = bindings().SETUP_TOKEN, enc = new TextEncoder();
    if (await first("SELECT 1 FROM users LIMIT 1")) throw conflict("Setup is already complete.");
    if (!t || t.length < 24 || !sameBytes(enc.encode(await sha256(t)), enc.encode(await sha256(c.body.token)))) throw new AppError(403, "BAD_TOKEN", "The setup token is not correct.");
    const id = uid();
    // The fixed state key lets only one first administrator be created, even with simultaneous requests.
    await tx([insert("state_events", { entity: "system", entity_id: "setup", from_state: "new", to_state: "done", at: now(), user_id: id }), insert("users", { id, username: c.body.username, name: c.body.name, role_id: "super_admin", password_hash: await hashSecret(c.body.password), created_at: now() }), c.audit("setup.complete", "user", id)]);
    const s = await createSession(id, c.req.headers);
    return json({ ok: true }, 200, { "set-cookie": cookie(STAFF_COOKIE, s.token, s.maxAge, secure(c.url)) });
  }),
  route("POST", "/auth/login", "public", z.object({ username: z.string().trim().min(1).max(60), password: z.string().min(1).max(200) }), async (c) => {
    const k = `login:${c.body.username.toLowerCase()}:${c.ip}`;
    await rateLimit(`login-ip:${c.ip}`, 40, 900); await rateLimit(k, 6, 900);
    // Also counted per name alone, so guesses spread over many addresses are stopped too.
    await rateLimit(`login-user:${c.body.username.toLowerCase()}`, 60, 3600);
    const u = await checkPassword(c.body.username, c.body.password);
    if (!u) { await c.audit("auth.failed", "user", undefined, { username: c.body.username }).run(); throw new AppError(401, "BAD_LOGIN", "Username or password is not correct."); }
    await clearLimit(k); await clearLimit(`login-user:${c.body.username.toLowerCase()}`);
    const s = await createSession(u.id, c.req.headers);
    await insert("audit_logs", { at: now(), user_id: u.id, user_name: u.name, branch_id: null, action: "auth.login", entity: "user", entity_id: u.id, detail: null, ip: c.ip }).run();
    return json({ must_change_password: !!u.must_change_password, has_pin: u.has_pin }, 200, { "set-cookie": cookie(STAFF_COOKIE, s.token, s.maxAge, secure(c.url)) });
  }),
  route("POST", "/auth/logout", "public", async (c) => {
    const t = readCookie(c.req.headers, STAFF_COOKIE);
    if (t) await run("DELETE FROM sessions WHERE token_hash=?", await sha256(t));
    return json({ ok: true }, 200, { "set-cookie": cookie(STAFF_COOKIE, "", 0, secure(c.url)) });
  }),
  route("GET", "/auth/me", "public", async (c) => {
    const u = await needUser(c.req.headers);
    return { user: u, branches: await all(`SELECT id,code,name FROM branches WHERE id IN (${marks(u.branches.length)}) ORDER BY code`, ...u.branches), business: await setting("business"), receipt: await setting("receipt"), tax: await setting("tax"), demo: !!(await first("SELECT EXISTS(SELECT 1 FROM stock_lots WHERE source='demo') OR EXISTS(SELECT 1 FROM sales WHERE id LIKE 'demo-%') d"))?.d };
  }),
  route("POST", "/auth/password", "staff", z.object({ current: z.string().min(1), next: zPass }), async (c) => {
    await rateLimit(`pw:${c.user.id}`, 8, 900);
    const r = await first("SELECT password_hash FROM users WHERE id=?", c.user.id);
    if (!(await verifySecret(c.body.current, r!.password_hash))) throw bad("Current password is not correct.");
    if (c.body.current === c.body.next) throw bad("Choose a different password.");
    const keep = await sha256(readCookie(c.req.headers, STAFF_COOKIE)!);
    await tx([update("users", c.user.id, { password_hash: await hashSecret(c.body.next), must_change_password: 0 }), stmt("DELETE FROM sessions WHERE user_id=? AND token_hash<>?", c.user.id, keep), c.audit("auth.password", "user", c.user.id)]);
  }),
  route("POST", "/auth/pin", "staff", z.object({ password: z.string().min(1).max(200), pin: zQuick.nullable() }), async (c) => {
    await rateLimit(`pw:${c.user.id}`, 8, 900);
    const r = await first("SELECT password_hash FROM users WHERE id=?", c.user.id);
    if (!(await verifySecret(c.body.password, r!.password_hash))) throw bad("Password is not correct.");
    await tx([update("users", c.user.id, { pin_hash: c.body.pin ? await hashSecret(c.body.pin) : null }), stmt("UPDATE sessions SET locked_at=NULL,pin_fails=0 WHERE user_id=?", c.user.id), c.audit(c.body.pin ? "auth.pin_set" : "auth.pin_removed", "user", c.user.id)]);
    return { ok: true };
  }),
  route("POST", "/auth/lock", "staff", async (c) => {
    if (!c.user.has_pin) throw bad("Set a PIN first.");
    await lock(c.req.headers); return { ok: true };
  }),
  route("POST", "/auth/unlock", "public", z.object({ pin: z.string().regex(/^\d{4}$/, "PIN is 4 digits") }), async (c) => {
    const { user, left } = await unlock(c.req.headers, c.body.pin);
    if (left === null) return { ok: true };
    if (left > 0) throw new AppError(422, "BAD_PIN", `Wrong PIN. ${left} ${left === 1 ? "try" : "tries"} left.`);
    await insert("audit_logs", { at: now(), user_id: user.id, user_name: user.name, branch_id: null, action: "auth.pin_blocked", entity: "user", entity_id: user.id, detail: null, ip: c.ip }).run();
    throw new AppError(401, "PIN_BLOCKED", "Too many wrong PINs. Sign in with your password.");
  }),

  route("GET", "/staff", "staff.manage", async () => ({ roles: await rolesList(), users: (await all("SELECT u.id,u.username,u.name,u.role_id,u.is_active,u.must_change_password,u.last_login_at,r.name role_name,r.rank,(SELECT json_group_array(branch_id) FROM user_branches b WHERE b.user_id=u.id) branches FROM users u JOIN roles r ON r.id=u.role_id ORDER BY u.name")).map((u) => ({ ...u, branches: JSON.parse(u.branches) })) })),
  ...["POST", "PATCH"].map((m) => route(m, m === "POST" ? "/staff" : "/staff/:id", "staff.manage", z.object({ username: zUser, name: z.string().trim().min(1).max(80), role_id: zId, branches: z.array(zId).max(50), is_active: zBool.default(true), password: zPass.nullish() }), async (c) => {
    const { branches, password, ...r } = c.body, id = m === "POST" ? uid() : c.params.id;
    const role = await first("SELECT * FROM roles WHERE id=?", r.role_id), target = m === "PATCH" ? await first("SELECT u.*,r.rank FROM users u JOIN roles r ON r.id=u.role_id WHERE u.id=?", id) : null;
    if (!role) throw notFound("Role");
    if (m === "PATCH" && !target) throw notFound("Staff member");
    if (role.rank > c.user.rank || (target && target.rank > c.user.rank)) throw new AppError(403, "FORBIDDEN", "You cannot manage someone with a higher role.");
    if (id === c.user.id && (!r.is_active || r.role_id !== c.user.role_id)) throw bad("You cannot remove your own access.");
    if (!role.permissions.includes('"*"') && !branches.length) throw bad("Choose at least one branch.");
    if (m === "POST" && !password) throw bad("Set a temporary password.");
    const row: Row = { ...r };
    if (password) Object.assign(row, { password_hash: await hashSecret(password), pin_hash: null, must_change_password: id === c.user.id ? 0 : 1 });
    await tx([m === "POST" ? insert("users", { id, ...row, created_at: now() }) : update("users", id, row), stmt("DELETE FROM user_branches WHERE user_id=?", id), insertMany("user_branches", branches.map((b) => ({ user_id: id, branch_id: b }))),
      m === "PATCH" && id !== c.user.id ? stmt("DELETE FROM sessions WHERE user_id=?", id) : null, c.audit("staff.save", "user", id, { role: r.role_id, branches, is_active: r.is_active, password_reset: !!password })]);
    return { id };
  })),
  route("GET", "/branches", "staff", (c) => all(can(c.user, "branches.manage") ? "SELECT * FROM branches ORDER BY code" : "SELECT id,code,name,is_active FROM branches ORDER BY code")),
  ...["POST", "PATCH"].map((m) => route(m, m === "POST" ? "/branches" : "/branches/:id", "branches.manage", z.object({ code: z.string().trim().min(1).max(8), name: z.string().trim().min(1).max(80), address: zOpt(200), phone: E164, whatsapp: E164, hours: zOpt(120), map_url: z.url({ protocol: /^https$/ }).nullish().or(z.literal("")).transform((v) => v || null), invoice_prefix: z.string().trim().regex(/^[A-Za-z0-9/-]{1,10}$/, "Use letters, numbers, - or /"), is_active: zBool.default(true), show_on_web: zBool.default(false) }), async (c) => {
    const id = m === "POST" ? uid() : c.params.id;
    if (c.body.show_on_web && !c.body.address) throw bad("Add the branch address before showing it on the website.");
    await tx([m === "POST" ? insert("branches", { id, ...c.body, created_at: now() }) : update("branches", id, c.body), c.audit("branch.save", "branch", id, c.body, m === "POST" ? null : id)]);
    return { id };
  })),
  route("GET", "/settings", "settings.manage|website.manage", async () => Object.fromEntries((await all("SELECT key,value FROM settings")).map((r) => [r.key, JSON.parse(r.value)]))),
  route("PUT", "/settings/:key", "settings.manage|website.manage", z.record(z.string(), z.unknown()), async (c) => {
    const s = Object.hasOwn(SETTINGS, c.params.key) ? SETTINGS[c.params.key] : null;
    if (!s) throw notFound("Setting");
    if (!can(c.user, s.perm)) throw new AppError(403, "FORBIDDEN", "You don't have permission to do this.");
    const p = s.schema.safeParse(c.body);
    if (!p.success) throw bad(`${p.error.issues[0].path.join(".")}: ${p.error.issues[0].message}`);
    await tx([stmt("UPDATE settings SET value=?,updated_at=?,updated_by=? WHERE key=?", JSON.stringify(p.data), now(), c.user.id, c.params.key), c.audit("settings.save", "settings", c.params.key, p.data)]);
  }),
  route("POST", "/media", "website.manage|settings.manage", async (c) => { const img = await readImage(c.req), key = `site/${uid()}.${img.ext}`; await putMedia(key, img.data, img.type); await c.audit("media.upload", "media", key).run(); return { key }; }),
  route("GET", "/banners", "website.manage", () => all("SELECT * FROM banners ORDER BY placement<>'hero',placement,sort,created_at DESC")),
  ...["POST", "PATCH"].map((m) => route(m, m === "POST" ? "/banners" : "/banners/:id", "website.manage", z.object({ title: z.string().trim().min(1).max(120), title_si: zOpt(120), body: zOpt(300), body_si: zOpt(300), link: z.string().trim().max(300).regex(/^(\/(?!\/)|https:\/\/)/, "Start with / or https://").nullish().or(z.literal("")).transform((v) => v || null), r2_key: zOpt(200), mobile_key: zOpt(200), cta: zOpt(40), cta_si: zOpt(40), tone: z.enum(["light", "cream", "dark"]).default("dark"), word: zOpt(14), placement: z.enum(["stage", "hero", "bakery", "essentials", "chocolates", "loyalty", "utility", "reload"]).default("hero"), starts_on: zDate.nullish().transform((v) => v || null), ends_on: zDate.nullish().transform((v) => v || null), sort: z.number().int().default(0), is_approved: zBool.default(false) }), async (c) => { const id = m === "POST" ? uid() : c.params.id; await tx([m === "POST" ? insert("banners", { id, ...c.body, created_at: now() }) : update("banners", id, c.body), c.audit("banner.save", "banner", id)]); return { id }; })),
  route("DELETE", "/banners/:id", "website.manage", async (c) => { await tx([stmt("DELETE FROM banners WHERE id=?", c.params.id), c.audit("banner.delete", "banner", c.params.id)]); }),
  route("GET", "/audit", "audit.view", (c) => { const q = `%${c.q("q") ?? ""}%`, before = Number(c.q("before")) || 9e15; return all("SELECT a.*,b.name branch_name FROM audit_logs a LEFT JOIN branches b ON b.id=a.branch_id WHERE a.id<? AND (a.action LIKE ? OR a.user_name LIKE ? OR a.entity LIKE ? OR a.entity_id LIKE ?) ORDER BY a.id DESC LIMIT 200", before, q, q, q, q); }),

  // Cash drawer
  route("GET", "/cash/current", "cash.session", async (c) => {
    const s = await first("SELECT * FROM cash_sessions WHERE user_id=? AND branch_id=? AND closed_at IS NULL", c.user.id, c.branch());
    return { session: s, movements: s ? await all("SELECT kind,COUNT(*) n,SUM(amount_cents) cents FROM cash_movements WHERE session_id=? GROUP BY kind", s.id) : [] };
  }),
  route("GET", "/cash/sessions", "cash.view_all", (c) => { const br = c.branches(); return all(`SELECT s.*,u.name user_name,b.name branch_name,s.opening_cents+COALESCE((SELECT SUM(amount_cents) FROM cash_movements m WHERE m.session_id=s.id),0) running_cents FROM cash_sessions s JOIN users u ON u.id=s.user_id JOIN branches b ON b.id=s.branch_id WHERE s.branch_id IN (${marks(br.length)}) ORDER BY s.opened_at DESC LIMIT 200`, ...br); }),
  route("GET", "/cash/sessions/:id", "cash.session|cash.view_all", async (c) => { const s = await first("SELECT s.*,u.name user_name,b.name branch_name FROM cash_sessions s JOIN users u ON u.id=s.user_id JOIN branches b ON b.id=s.branch_id WHERE s.id=?", c.params.id); if (!s || !c.user.branches.includes(s.branch_id) || (s.user_id !== c.user.id && !can(c.user, "cash.view_all"))) throw notFound("Drawer"); return { ...s, movements: await all("SELECT * FROM cash_movements WHERE session_id=? ORDER BY at", s.id) }; }),
  route("POST", "/cash/open", "cash.session", z.object({ opening_cents: zCents }), async (c) => { const id = uid(), branch = c.branch(); await tx([insert("cash_sessions", { id, branch_id: branch, user_id: c.user.id, opened_at: now(), business_date: today(), opening_cents: c.body.opening_cents }), c.audit("cash.open", "cash_session", id, c.body, branch)]); return { id }; }),
  route("POST", "/cash/move", "cash.session", z.object({ kind: z.enum(["cash_in", "cash_out"]), amount_cents: zCents.min(1), note: z.string().trim().min(3, "Say what the cash is for").max(200) }), async (c) => { const branch = c.branch(), s = await openSession(c.user.id, branch), b = c.body; await tx([cashMove(s, b.kind, b.kind === "cash_in" ? b.amount_cents : -b.amount_cents, null, c.user.id, b.note), c.audit(`cash.${b.kind}`, "cash_session", s, b, branch)]); }),
  route("POST", "/cash/close", "cash.session", z.object({ counted_cents: zCents, note: zOpt() }), async (c) => {
    const branch = c.branch(), s = await openSession(c.user.id, branch);
    // Expected cash is summed inside the update, so a sale landing at the same moment is either counted or refused.
    const r = await stmt("UPDATE cash_sessions SET closed_at=?,counted_cents=?,note=?,expected_cents=opening_cents+COALESCE((SELECT SUM(amount_cents) FROM cash_movements WHERE session_id=cash_sessions.id),0) WHERE id=? AND closed_at IS NULL RETURNING *", now(), c.body.counted_cents, c.body.note, s).first();
    if (!r) throw conflict("This drawer was already closed.");
    await c.audit("cash.close", "cash_session", s, { expected: r.expected_cents, counted: r.counted_cents }, branch).run();
    return r;
  }),
  route("GET", "/expenses", "expenses.manage", (c) => { const br = c.branches(), d = zDate.catch(today()); return all(`SELECT e.*,b.name branch_name,u.name user_name FROM expenses e JOIN branches b ON b.id=e.branch_id JOIN users u ON u.id=e.user_id WHERE e.branch_id IN (${marks(br.length)}) AND e.business_date BETWEEN ? AND ? ORDER BY e.created_at DESC LIMIT 500`, ...br, d.parse(c.q("from") ?? today()), d.parse(c.q("to") ?? today())); }),
  route("POST", "/expenses", "expenses.manage", z.object({ idempotency_key: zKey, category: z.string().trim().min(1).max(60), amount_cents: zCents.min(1), method: z.enum(["cash", "card", "bank_transfer"]), business_date: zDate, note: zOpt() }), async (c) => {
    const b = c.body, branch = c.branch(), id = uid(), s = b.method === "cash" ? await openSession(c.user.id, branch) : null;
    if (b.business_date > today()) throw bad("The date is in the future.");
    await tx([insert("expenses", { id, branch_id: branch, ...b, user_id: c.user.id, created_at: now() }), s ? cashMove(s, "expense", -b.amount_cents, id, c.user.id, b.category) : null, c.audit("expense.create", "expense", id, { category: b.category, amount_cents: b.amount_cents }, branch)]);
    return { id };
  }),
  route("POST", "/expenses/:id/void", "expenses.manage", async (c) => {
    const e = await first("SELECT * FROM expenses WHERE id=?", c.params.id);
    if (!e || !c.user.branches.includes(e.branch_id)) throw notFound("Expense");
    if (e.voided_at) throw conflict("Already voided.");
    const s = e.method === "cash" ? await openSession(c.user.id, e.branch_id) : null;
    await tx([insert("state_events", { entity: "expense", entity_id: e.id, from_state: "active", to_state: "voided", at: now(), user_id: c.user.id }), update("expenses", e.id, { voided_at: now() }), s ? cashMove(s, "cash_in", e.amount_cents, e.id, c.user.id, `Expense voided: ${e.category}`) : null, c.audit("expense.void", "expense", e.id, undefined, e.branch_id)]);
  }),
];
