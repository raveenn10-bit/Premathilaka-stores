import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { test } from "node:test";

const BASE = process.env.BASE!, PASS = "a-long-test-password";
type J = any; // test responses are checked by assertion
class Client {
  cookie = ""; branch = "";
  async raw(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
    const r = await fetch(`${BASE}/api${path}`, { method, headers: { ...(body !== undefined ? { "content-type": "application/json" } : {}), cookie: this.cookie, ...(this.branch ? { "x-branch-id": this.branch } : {}), ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
    const c = r.headers.get("set-cookie"); if (c) this.cookie = c.split(";")[0];
    return { status: r.status, data: (await r.json()) as J };
  }
  async ok(method: string, path: string, body?: unknown) { const r = await this.raw(method, path, body); assert.equal(r.status, 200, `${method} ${path} → ${r.status} ${JSON.stringify(r.data)}`); return r.data; }
  async fails(code: string, method: string, path: string, body?: unknown) { const r = await this.raw(method, path, body); assert.equal(r.data.error?.code, code, `${method} ${path} → ${r.status} ${JSON.stringify(r.data).slice(0, 300)}`); return r.data.error; }
}
const key = () => randomUUID();
const day = (n = 0) => new Date(Date.now() + 330 * 6e4 + n * 864e5).toISOString().slice(0, 10);
const owner = new Client(), cash1 = new Client(), cash2 = new Client(), mgr = new Client(), inv = new Client(), acct = new Client(), anon = new Client();
const ids: Record<string, string> = {};
const cash = (a: number) => [{ method: "cash", amount_cents: a }];
const bill = (o: J) => ({ idempotency_key: key(), bill_discount_cents: 0, points_redeem: 0, ...o });
const stock = async (p: string, b: string) => (await owner.ok("GET", `/products/${p}`)).stock.find((s: J) => s.branch_id === b).qty_milli;

test("setup creates exactly one first administrator", async () => {
  await anon.fails("BAD_TOKEN", "POST", "/auth/setup", { token: "wrong", name: "X", username: "xxx", password: PASS });
  await anon.fails("SIGN_IN", "GET", "/products");
  const body = { token: process.env.SETUP_TOKEN, name: "Owner", username: "owner", password: PASS };
  const [a, b] = await Promise.all([owner.raw("POST", "/auth/setup", body), new Client().raw("POST", "/auth/setup", { ...body, username: "other" })]);
  assert.deepEqual([a.status, b.status].sort(), [200, 409]);
  if (a.status !== 200) assert.fail("race winner differs; rerun");
  owner.branch = "br_1";
});

test("staff, forced password change and branch assignment", async () => {
  const make = async (c: Client, username: string, role_id: string, branches: string[]) => {
    const u = await owner.ok("POST", "/staff", { username, name: username, role_id, branches, password: "temporary-pass-1" }); ids[username] = u.id;
    await c.ok("POST", "/auth/login", { username, password: "temporary-pass-1" });
    await c.fails("CHANGE_PASSWORD", "GET", "/categories");
    await c.ok("POST", "/auth/password", { current: "temporary-pass-1", next: PASS }); c.branch = branches[0];
  };
  await make(cash1, "cashier1", "cashier", ["br_1"]); await make(cash2, "cashier2", "cashier", ["br_2"]); await make(mgr, "manager1", "branch_manager", ["br_1"]); await make(inv, "stock1", "inventory_manager", ["br_1", "br_2"]); await make(acct, "acct", "accountant", ["br_1"]);
  await mgr.fails("FORBIDDEN", "POST", "/staff", { username: "evil", name: "e", role_id: "super_admin", branches: [], password: PASS });
});

test("cross-site writes and weak input are refused", async () => {
  assert.equal((await owner.raw("POST", "/cash/open", { opening_cents: 0 }, { origin: "https://evil.example" })).data.error.code, "BAD_ORIGIN");
  await owner.fails("INVALID", "POST", "/cash/open", { opening_cents: -1 }); await owner.fails("INVALID", "POST", "/cash/open", { opening_cents: 1.5 });
  await owner.fails("NOT_FOUND", "PUT", "/settings/constructor", {});
});

test("products need a selling price and approval; MRP is never used as the price", async () => {
  const p = async (n: string, o: J = {}) => (await inv.ok("POST", "/products", { name: n, brand: "Test", pack_size: "1", ...o })).id;
  ids.a = await p("Alpha", { mrp_cents: 10000, barcode: "4006381333931", packs: [{ label: "Case", units: 12, retail_cents: 100000, barcode: "CASE-A" }] }); ids.b = await p("Beta", { retail_cents: 3333 }); ids.rice = await p("Rice", { uom: "kg", retail_cents: 24000 });
  await owner.fails("NO_PRICE", "POST", `/products/${ids.a}/review`, { decision: "approve" });
  await inv.fails("FORBIDDEN", "POST", `/products/${ids.b}/review`, { decision: "approve" });
  const full = { name: "Alpha", brand: "Test", pack_size: "1", mrp_cents: 10000, barcode: "4006381333931" };
  let packs = (await owner.ok("GET", `/products/${ids.a}`)).packs;
  ids.case = packs[0].id;
  await owner.fails("ABOVE_MRP", "PATCH", `/products/${ids.a}`, { ...full, retail_cents: 10001, packs });
  packs = packs.map(({ id, label, units, barcode, retail_cents }: J) => ({ id, label, units, barcode, retail_cents }));
  await owner.ok("PATCH", `/products/${ids.a}`, { ...full, retail_cents: 9500, wholesale_cents: 9000, packs });
  await inv.fails("DUPLICATE_BARCODE", "POST", "/products", { name: "Copy", barcode: "CASE-A" });
  // A barcode scanned at the till is tied to a product without taking it off sale, and never to two products.
  await owner.fails("DUPLICATE_BARCODE", "POST", `/products/${ids.b}/barcode`, { barcode: "4006381333931" }); await owner.ok("POST", `/products/${ids.b}/barcode`, { barcode: "4791234567891" }); await cash1.fails("FORBIDDEN", "POST", `/products/${ids.b}/barcode`, { barcode: "4791234567899" });
  assert.equal((await owner.ok("GET", `/products/${ids.b}`)).barcode, "4791234567891");
  for (const x of ["a", "b", "rice"]) await owner.ok("POST", `/products/${ids[x]}/review`, { decision: "approve" });
  // An edit by someone without approval rights takes the product off sale
  const r = await inv.ok("PATCH", `/products/${ids.b}`, { name: "Beta", brand: "Test", pack_size: "1", retail_cents: 3000, packs: [] }); assert.equal(r.needs_approval, true);
  await owner.ok("PATCH", `/products/${ids.b}`, { name: "Beta", brand: "Test", pack_size: "1", retail_cents: 3333, packs: [] }); await owner.ok("POST", `/products/${ids.b}/review`, { decision: "approve" });
});

test("each shop can have its own price; empty means the normal price", async () => {
  const at = async (c: Client, id: string) => { const d = await c.ok("GET", "/pos/catalogue"); return [...d.products, ...d.packs].find((x: J) => x.id === id).retail_cents; };
  const put = (branch_id: string, item_id: string, retail_cents: number | null) => ({ items: [{ branch_id, item_id, retail_cents }] });
  await inv.fails("FORBIDDEN", "PUT", "/branch-prices", put("br_2", ids.a, 9000)); await mgr.fails("FORBIDDEN", "PUT", "/branch-prices", put("br_2", ids.a, 9000));
  await owner.fails("ABOVE_MRP", "PUT", "/branch-prices", put("br_2", ids.a, 10001)); await owner.fails("NOT_FOUND", "PUT", "/branch-prices", put("br_2", "nope", 100));
  await owner.ok("PUT", "/branch-prices", { items: [{ branch_id: "br_2", item_id: ids.a, retail_cents: 8800 }, { branch_id: "br_2", item_id: ids.case, retail_cents: 90000 }] });
  assert.deepEqual([await at(cash1, ids.a), await at(cash2, ids.a), await at(cash1, ids.case), await at(cash2, ids.case)], [9500, 8800, 100000, 90000]);
  assert.deepEqual((await owner.ok("GET", "/branch-prices")).find((r: J) => r.item_id === ids.a).prices, { br_2: 8800 });
  const p = await owner.ok("GET", `/products/${ids.a}`), packs = p.packs.map(({ id, label, units, barcode, retail_cents }: J) => ({ id, label, units, barcode, retail_cents })), full = { name: "Alpha", brand: "Test", pack_size: "1", barcode: "4006381333931", wholesale_cents: 8000, packs };
  await owner.fails("ABOVE_MRP", "PATCH", `/products/${ids.a}`, { ...full, mrp_cents: 8700, retail_cents: 8600 });
  // The sale itself charges the shop's price, not only the screen.
  const d = await cash2.ok("POST", "/cash/open", { opening_cents: 0 }), r = await cash2.raw("POST", "/sales", bill({ items: [{ product_id: ids.a, qty_milli: 1000 }], expected_total_cents: 9500, payments: cash(9500) }));
  assert.equal(r.data.error.code, "TOTAL_CHANGED"); assert.equal(r.data.error.detail.total_cents, 8800); assert.ok(d);
  await owner.ok("PUT", "/branch-prices", { items: [{ branch_id: "br_2", item_id: ids.a, retail_cents: null }, { branch_id: "br_2", item_id: ids.case, retail_cents: null }] });
  assert.equal(await at(cash2, ids.a), 9500);
});

test("purchasing: case cost, free units, supplier balance, no double posting", async () => {
  ids.sup = (await owner.ok("POST", "/suppliers", { name: "Test Supplier" })).id;
  const b = { idempotency_key: key(), supplier_id: ids.sup, supplier_invoice_no: "INV-1", invoice_date: day(), items: [
    { product_id: ids.a, pack_label: "Case", units_per_pack: 12, pack_qty_milli: 2000, free_units_milli: 1000, line_total_cents: 200000, batch_no: "L1", expiry: day(10) },
    { product_id: ids.b, pack_label: "Unit", units_per_pack: 1, pack_qty_milli: 5000, line_total_cents: 10000 }, { product_id: ids.rice, pack_label: "Bag", units_per_pack: 25, pack_qty_milli: 1000, line_total_cents: 500000 }] };
  const [x, y] = await Promise.all([mgr.raw("POST", "/purchases", b), mgr.raw("POST", "/purchases", b)]); assert.ok([x, y].some((r) => r.status === 200));
  assert.equal(await stock(ids.a, "br_1"), 25000);
  await mgr.fails("DUPLICATE_INVOICE", "POST", "/purchases", { ...b, idempotency_key: key() });
  const lots = await mgr.ok("GET", `/stock/lots?product=${ids.a}`); assert.equal(lots[0].unit_cost_e5, 8000000); // 200000c / 25 = Rs 80.00
  assert.equal((await owner.ok("GET", "/suppliers")).find((s: J) => s.id === ids.sup).balance_cents, 710000);
  await acct.ok("POST", `/suppliers/${ids.sup}/payments`, { amount_cents: 210000, method: "bank_transfer", idempotency_key: key() });
  await mgr.ok("POST", `/suppliers/${ids.sup}/returns`, { idempotency_key: key(), credit_cents: 2000, reason: "Damaged on arrival", items: [{ product_id: ids.b, qty_milli: 1000 }] });
  assert.equal((await owner.ok("GET", "/suppliers")).find((s: J) => s.id === ids.sup).balance_cents, 498000);
  await cash1.fails("FORBIDDEN", "GET", "/purchases");
});

test("purchase costs never reach cashiers or the public", async () => {
  for (const [c, path] of [[cash1, "/products"], [cash1, `/products/${ids.a}`], [cash1, "/pos/catalogue"], [anon, "/public/products"]] as [Client, string][]) {
    const t = JSON.stringify((await c.raw("GET", path)).data); assert.ok(!/cost|source_ref|review_notes|supplier_id":"/.test(t.replace(/"supplier_id":null/g, "")) || path.startsWith("/products"), path);
    assert.ok(!/ref_cost_e5|unit_cost|cost_cents/.test(t), path);
  }
  assert.equal((await anon.ok("GET", "/public/products")).total, 0);
  await owner.ok("POST", `/products/${ids.a}/visibility`, { is_active: true, show_on_web: true, show_price_on_web: false, is_featured: false });
  let i = (await anon.ok("GET", "/public/products")).items[0]; assert.equal(i.price_cents, null);
  await owner.ok("POST", `/products/${ids.a}/visibility`, { is_active: true, show_on_web: true, show_price_on_web: true, is_featured: true });
  i = (await anon.ok("GET", "/public/products?q=alph")).items[0]; assert.equal(i.price_cents, 9500);
});

test("checkout: drawer, totals, change, stock, replay", async () => {
  const b = bill({ items: [{ product_id: ids.a, qty_milli: 2000 }, { product_id: ids.rice, qty_milli: 1250 }], expected_total_cents: 49000, payments: cash(49000), cash_received_cents: 50000 });
  await cash1.fails("NO_CASH_SESSION", "POST", "/sales", b);
  await cash1.ok("POST", "/cash/open", { opening_cents: 100000 }); await cash1.fails("SESSION_OPEN", "POST", "/cash/open", { opening_cents: 0 });
  await cash1.fails("TOTAL_CHANGED", "POST", "/sales", { ...b, expected_total_cents: 1 });
  await cash1.fails("PAYMENT_MISMATCH", "POST", "/sales", { ...b, payments: cash(100) });
  await cash1.fails("WHOLE_UNITS", "POST", "/sales", { ...b, items: [{ product_id: ids.a, qty_milli: 1500 }] });
  const five = await Promise.all(Array.from({ length: 5 }, () => cash1.raw("POST", "/sales", b)));
  assert.ok(five.every((r) => r.status === 200), JSON.stringify(five.map((r) => r.data.error))); assert.equal(new Set(five.map((r) => r.data.id)).size, 1);
  assert.equal(five[0].data.change_cents, 1000); assert.equal(await stock(ids.a, "br_1"), 23000); assert.equal(await stock(ids.rice, "br_1"), 23750);
  await cash1.fails("IDEMPOTENCY_MISMATCH", "POST", "/sales", { ...b, note: "changed" }); ids.sale1 = five[0].data.id; assert.ok(!JSON.stringify(five[0].data).includes("cogs"));
});

test("two tills cannot sell the same last units", async () => {
  await mgr.ok("POST", "/cash/open", { opening_cents: 50000 }); await mgr.fails("DRAWER_SHORT", "POST", "/cash/move", { kind: "cash_out", amount_cents: 50001, note: "Too much" }); // Beta has 4 left
  const r = await Promise.all(Array.from({ length: 6 }, (_, i) => (i % 2 ? mgr : cash1).raw("POST", "/sales", bill({ items: [{ product_id: ids.b, qty_milli: 1000 }], expected_total_cents: 3333, payments: cash(3333) }))));
  assert.equal(r.filter((x) => x.status === 200).length, 4, JSON.stringify(r.map((x) => x.data.error?.code))); assert.ok(r.filter((x) => x.status !== 200).every((x) => ["OUT_OF_STOCK", "STOCK_RACE"].includes(x.data.error.code))); assert.equal(await stock(ids.b, "br_1"), 0);
});

test("packs sell at the pack price and deduct units; mixed payments", async () => {
  const s = await cash1.ok("POST", "/sales", bill({ items: [{ product_id: ids.a, pack_id: ids.case, qty_milli: 1000 }], expected_total_cents: 100000, payments: [...cash(40000), { method: "card", amount_cents: 60000, reference: "SLIP1" }] }));
  assert.equal(await stock(ids.a, "br_1"), 11000); assert.equal(s.payments.length, 2);
});

test("discounts, custom prices and credit need authority", async () => {
  const d = bill({ items: [{ product_id: ids.a, qty_milli: 1000 }], bill_discount_cents: 500, expected_total_cents: 9000, payments: cash(9000) });
  await cash1.fails("APPROVAL_REQUIRED", "POST", "/sales", d); await cash1.fails("APPROVAL_DENIED", "POST", "/sales", { ...d, approval: { username: "cashier2", password: PASS } });
  await cash1.ok("POST", "/sales", { ...d, approval: { username: "manager1", password: PASS } });
  await mgr.fails("ABOVE_MRP", "POST", "/sales", bill({ items: [{ product_id: ids.a, qty_milli: 1000, custom_price_cents: 10100 }], expected_total_cents: 10100, payments: cash(10100) }));
  ids.cust = (await cash1.ok("POST", "/customers", { mobile: "+94 77 123 4567", name: "Test Customer", pin: "482913" })).id;
  await cash1.fails("DUPLICATE", "POST", "/customers", { mobile: "0771234567", name: "Again" }); await cash1.fails("FORBIDDEN", "PATCH", `/customers/${ids.cust}`, { credit_limit_cents: 1000000 });
  const cr = () => bill({ customer_id: ids.cust, items: [{ product_id: ids.a, qty_milli: 1000 }], expected_total_cents: 9500, payments: [{ method: "credit", amount_cents: 9500 }] });
  await mgr.fails("CREDIT_LIMIT", "POST", "/sales", cr()); await owner.ok("PATCH", `/customers/${ids.cust}`, { credit_limit_cents: 10000 });
  const s = await mgr.ok("POST", "/sales", cr()); await mgr.fails("CREDIT_LIMIT", "POST", "/sales", cr());
  // Returning a credit sale lowers the debt instead of paying out cash
  const r = await mgr.ok("POST", `/sales/${s.id}/refunds`, { idempotency_key: key(), items: [{ sale_item_id: s.items[0].id, qty_milli: 1000, restock: true }], method: "cash", reason: "Wrong item" });
  assert.equal(r.refunds[0].money_cents, 0); assert.equal(r.refunds[0].credit_cents, 9500); assert.equal((await owner.ok("GET", `/customers/${ids.cust}`)).credit_balance_cents, 0);
});

test("loyalty stays off until approved, then earns, redeems and reverses exactly", async () => {
  await cash1.fails("LOYALTY_OFF", "POST", "/sales", bill({ customer_id: ids.cust, points_redeem: 5, items: [{ product_id: ids.a, qty_milli: 1000 }], expected_total_cents: 9500, payments: cash(9500) }));
  const cfg = { approved: true, earn_spend_cents: null, earn_points: 1, redeem_cents_per_point: null, min_redeem_points: 0, max_redeem_pct: 100, expiry_days: 365, birthday_pct: 100, earn_on_credit: false };
  await mgr.fails("FORBIDDEN", "PUT", "/loyalty/config", cfg); await owner.fails("INVALID", "PUT", "/loyalty/config", cfg); await owner.ok("PUT", "/loyalty/config", { ...cfg, earn_spend_cents: 1000, redeem_cents_per_point: 100 });
  const pts = async () => (await owner.ok("GET", `/customers/${ids.cust}`)).points_balance;
  const s1 = await cash1.ok("POST", "/sales", bill({ customer_id: ids.cust, items: [{ product_id: ids.a, qty_milli: 3000 }], expected_total_cents: 28500, payments: cash(28500) })); assert.equal(s1.points_earned, 28); assert.equal(s1.points_before, 0); assert.equal(s1.items[0].mrp_cents, 10000); assert.equal(await pts(), 28);
  // The same points spent at two tills at once: only one succeeds
  const red = () => bill({ customer_id: ids.cust, points_redeem: 20, items: [{ product_id: ids.a, qty_milli: 1000 }], expected_total_cents: 9500, payments: cash(7500) });
  const r = await Promise.all([cash1.raw("POST", "/sales", red()), mgr.raw("POST", "/sales", red())]); assert.deepEqual(r.map((x) => x.status).sort(), [200, 409]); assert.equal(await pts(), 28 - 20 + 7);
  const s2 = r.find((x) => x.status === 200)!.data;
  const back = await mgr.ok("POST", `/sales/${s2.id}/refunds`, { idempotency_key: key(), items: [{ sale_item_id: s2.items[0].id, qty_milli: 1000, restock: true }], method: "cash", reason: "Returned" });
  assert.equal(back.refunds[0].money_cents, 7500); assert.equal(await pts(), 28);
  await owner.fails("INVALID", "POST", `/customers/${ids.cust}/points`, { points: 5, reason: "", idempotency_key: key() }); await owner.fails("INSUFFICIENT_POINTS", "POST", `/customers/${ids.cust}/points`, { points: -999, reason: "Correction", idempotency_key: key() });
  // Partial returns, one at a time, end at zero earned
  for (let i = 0; i < 3; i++) await mgr.ok("POST", `/sales/${s1.id}/refunds`, { idempotency_key: key(), items: [{ sale_item_id: s1.items[0].id, qty_milli: 1000, restock: true }], method: "cash", reason: "Returned" });
  assert.equal(await pts(), 0); await mgr.fails("ALREADY_RETURNED", "POST", `/sales/${s1.id}/refunds`, { idempotency_key: key(), items: [{ sale_item_id: s1.items[0].id, qty_milli: 1000, restock: true }], method: "cash", reason: "Again" });
});

test("refunds: approval, simultaneous attempts and restocking", async () => {
  const s = await cash1.ok("GET", `/sales/${ids.sale1}`), before = await stock(ids.a, "br_1"), it = s.items.find((i: J) => i.product_id === ids.a);
  const body = () => ({ idempotency_key: key(), items: [{ sale_item_id: it.id, qty_milli: 2000, restock: true }], method: "cash", reason: "Damaged" });
  await cash1.fails("APPROVAL_REQUIRED", "POST", `/sales/${s.id}/refunds`, body()); await cash2.fails("BRANCH_FORBIDDEN", "POST", `/sales/${s.id}/refunds`, body());
  const r = await Promise.all([mgr.raw("POST", `/sales/${s.id}/refunds`, body()), mgr.raw("POST", `/sales/${s.id}/refunds`, body())]);
  assert.equal(r.filter((x) => x.status === 200).length, 1); assert.equal(await stock(ids.a, "br_1"), before + 2000);
});

test("branch isolation", async () => {
  cash1.branch = "br_2"; await cash1.fails("BRANCH_FORBIDDEN", "GET", "/pos/catalogue"); cash1.branch = "br_1";
  await cash1.fails("BRANCH_FORBIDDEN", "GET", "/sales?branch=br_2"); await cash2.fails("NOT_FOUND", "GET", `/sales/${ids.sale1}`); await mgr.fails("BRANCH_FORBIDDEN", "GET", "/reports?branch=br_2");
  assert.ok((await mgr.ok("GET", "/reports")).branches.every((b: J) => b.branch_id === "br_1")); await cash1.fails("FORBIDDEN", "GET", "/reports");
});

test("transfers move stock once and record shortages", async () => {
  const t = await mgr.ok("POST", "/transfers", { from_branch: "br_1", to_branch: "br_2", items: [{ product_id: ids.a, qty_milli: 4000 }] }), before = await stock(ids.a, "br_1");
  await mgr.fails("STATE_CHANGED", "POST", `/transfers/${t.id}/dispatch`); await inv.fails("FORBIDDEN", "POST", `/transfers/${t.id}/approve`); await mgr.ok("POST", `/transfers/${t.id}/approve`);
  const d = await Promise.all([mgr.raw("POST", `/transfers/${t.id}/dispatch`), inv.raw("POST", `/transfers/${t.id}/dispatch`), inv.raw("POST", `/transfers/${t.id}/cancel`)]); assert.equal(d.filter((x) => x.status === 200).length, 1, JSON.stringify(d.map((x) => x.data)));
  if (d[2].status === 200) return; // cancel won the race: nothing left to receive
  assert.equal(await stock(ids.a, "br_1"), before - 4000);
  const item = (await inv.ok("GET", `/transfers/${t.id}`)).items[0].id; await mgr.fails("BRANCH_FORBIDDEN", "POST", `/transfers/${t.id}/receive`, { items: [{ id: item, received_milli: 4000 }] });
  const rec = await inv.ok("POST", `/transfers/${t.id}/receive`, { items: [{ id: item, received_milli: 3000 }] }); assert.equal(rec.short[0].missing_milli, 1000); assert.equal(await stock(ids.a, "br_2"), 3000);
  await inv.fails("STATE_CHANGED", "POST", `/transfers/${t.id}/receive`, { items: [{ id: item, received_milli: 3000 }] });
});

test("bill payments: manual mode, duplicates, pending recovery, revenue separation", async () => {
  ids.biller = (await owner.ok("POST", "/billers", { name: "Test Electricity", category: "electricity", commission_bp: 100, service_charge_cents: 2000 })).id;
  const rep = async () => (await owner.ok("GET", "/reports?branch=br_1")).summary, r0 = await rep();
  const b = (o: J = {}) => ({ idempotency_key: key(), biller_id: ids.biller, account_no: "1234567890", amount_cents: 500000, service_charge_cents: 2000, method: "cash", provider_ref: "REF1", ...o });
  await cash1.fails("PROVIDER_OFF", "POST", "/services", b({ mode: "api" })); await cash1.fails("REFERENCE_REQUIRED", "POST", "/services", b({ provider_ref: null })); await cash1.fails("INVALID", "POST", "/services", b({ service_charge_cents: 9999 }));
  const one = b(), two = await Promise.all([cash1.raw("POST", "/services", one), cash1.raw("POST", "/services", one)]); assert.ok(two.some((r) => r.status === 200)); assert.equal((await cash1.ok("POST", "/services", one)).replayed, true);
  await cash1.fails("POSSIBLE_DUPLICATE", "POST", "/services", b({ provider_ref: "REF2" })); await cash1.fails("DUPLICATE_REFERENCE", "POST", "/services", b({ confirm_duplicate: true }));
  const r1 = await rep(); assert.equal(r1.service_revenue - r0.service_revenue, 7000); assert.equal(r1.net_sales, r0.net_sales); assert.equal(r1.service_volume - r0.service_volume, 500000);
  const p = await cash1.ok("POST", "/services", b({ account_no: "555000111", provider_ref: null, status: "pending" })); await cash1.fails("FORBIDDEN", "POST", `/services/${p.id}/resolve`, { status: "failed", note: "Provider declined" });
  const f = await Promise.all([mgr.raw("POST", `/services/${p.id}/resolve`, { status: "failed", note: "Provider declined" }), mgr.raw("POST", `/services/${p.id}/resolve`, { status: "completed", provider_ref: "REF9", note: "Went through" })]); assert.equal(f.filter((x) => x.status === 200).length, 1);
});

test("Pay&Go webhook checks its signature and age", async () => {
  const raw = JSON.stringify({ hello: 1 }), t = Math.floor(Date.now() / 1000), sig = (ts: number, body = raw) => `t=${ts}, v1=${createHmac("sha256", process.env.WEBHOOK_SECRET!).update(`${ts}.${body}`).digest("hex")}`;
  const send = (s: string) => fetch(`${BASE}/api/webhooks/paygo`, { method: "POST", body: raw, headers: { "x-paygo-signature": s } }).then((r) => r.status);
  assert.equal(await send(sig(t)), 200); assert.equal(await send(sig(t, "{}")), 401); assert.equal(await send(sig(t - 900)), 401); assert.equal(await send(""), 401);
});

test("import: staged, duplicates found, committed once, inactive", async () => {
  const rows = [{ sku: "PREM-0101", name: "Set Yoghurt", brand: "K", pack_size: "80g", cost: "64.0", mrp: "", supplier: "S One; S Two", status: "Readable" }, { sku: "PREM-0102", name: "රුලං", status: "Review", cost: "" }, { sku: "PREM-0103", name: "Alpha", brand: "Test", pack_size: "1", cost: "3.96" }, { sku: "PREM-0104", name: "Bad", mrp: "12/50" }, { sku: "PREM-0105", name: "Set Yoghurt", brand: "K", pack_size: "80 g", stock_1: "99" }];
  const id = (await inv.ok("POST", "/imports", { file_name: "x.csv", rows })).id, v = await inv.ok("GET", `/imports/${id}`);
  assert.deepEqual(v.rows.map((r: J) => r.severity), ["ok", "warning", "duplicate", "error", "duplicate"]); assert.equal(v.rows[2].duplicate_of, ids.a); await inv.fails("FORBIDDEN", "POST", `/imports/${id}/commit`);
  await owner.ok("POST", `/imports/${id}/actions`, { ids: [v.rows[2].id], action: "merge" }); const c = await Promise.all([owner.raw("POST", `/imports/${id}/commit`), owner.raw("POST", `/imports/${id}/commit`)]); assert.equal(c.filter((x) => x.status === 200).length, 1);
  const all = await owner.ok("GET", "/products"), y = all.find((p: J) => p.sku === "PREM-0101"); assert.equal(y.status, "unverified"); assert.equal(y.is_active, 0); assert.equal(y.retail_cents, null); assert.equal(y.ref_cost_e5, 6400000); assert.equal(y.supplier_name, "S One"); assert.equal(await stock(all.find((p: J) => p.sku === "PREM-0105").id, "br_1"), 0);
});

test("opening stock, expiry and write-offs", async () => {
  await inv.ok("POST", "/stock/opening", { idempotency_key: key(), items: [{ sku: "PREM-0101", qty_milli: 10000, expiry: day(-1) }] }); await inv.fails("HAS_HISTORY", "POST", "/stock/opening", { idempotency_key: key(), items: [{ sku: "PREM-0101", qty_milli: 1000 }] });
  const p = (await owner.ok("GET", "/products")).find((x: J) => x.sku === "PREM-0101"); await owner.ok("PATCH", `/products/${p.id}`, { name: p.name, brand: p.brand, pack_size: p.pack_size, retail_cents: 8000, packs: [] }); await owner.ok("POST", `/products/${p.id}/review`, { decision: "approve" });
  await cash1.fails("OUT_OF_STOCK", "POST", "/sales", bill({ items: [{ product_id: p.id, qty_milli: 1000 }], expected_total_cents: 8000, payments: cash(8000) }));
  await inv.fails("OUT_OF_STOCK", "POST", "/stock/adjustments", { product_id: p.id, kind: "expired", qty_milli: -11000, reason: "Expired", idempotency_key: key() }); await inv.ok("POST", "/stock/adjustments", { product_id: p.id, kind: "expired", qty_milli: -10000, reason: "Expired", idempotency_key: key() }); assert.equal(await stock(p.id, "br_1"), 0);
});

test("photos: only real images, private until approved", async () => {
  const send = (body: Uint8Array) => fetch(`${BASE}/api/products/${ids.a}/images`, { method: "POST", body: new Uint8Array(body), headers: { cookie: inv.cookie, "content-type": "image/webp" } });
  assert.equal((await send(Buffer.from("<svg onload=alert(1)>aaaaaaaaaaaaaaaa"))).status, 422);
  const r = await send((await import("node:fs")).readFileSync("public/images/cat-dairy.webp")), i = (await r.json()) as J; assert.equal(i.status, "pending");
  const see = async (cookie = "") => { const x = await fetch(`${BASE}/media/${i.key}`, { headers: { cookie } }); await x.arrayBuffer(); return x.status; };
  assert.equal(await see(), 404); assert.equal(await see(inv.cookie), 200); await inv.fails("FORBIDDEN", "POST", `/images/${i.id}`, { action: "approve" }); await owner.ok("POST", `/images/${i.id}`, { action: "approve" }); assert.equal(await see(), 200);
});

test("held bills resume once; promotions apply; customer portal", async () => {
  const h = await cash1.ok("POST", "/held", { label: "Red shirt", cart: { lines: [] } }), r = await Promise.all([cash1.raw("DELETE", `/held/${h.id}`), mgr.raw("DELETE", `/held/${h.id}`)]); assert.deepEqual(r.map((x) => x.status).sort(), [200, 409]);
  await owner.ok("POST", "/promotions", { name: "Offer", product_id: ids.a, price_cents: 9000, starts_on: day(), ends_on: day(1), is_approved: true, show_on_web: true }); await cash1.ok("POST", "/sales", bill({ items: [{ product_id: ids.a, qty_milli: 1000 }], expected_total_cents: 9000, payments: cash(9000) }));
  assert.equal((await anon.ok("GET", "/public/products?offers=1")).items[0].offer_cents, 9000);
  // The server, not the browser, decides cart prices and stock, and shares no quantities
  const cart = await anon.ok("POST", "/public/cart", { items: [{ id: ids.a, qty: 2, price: 1 }, { id: "nope", qty: 1 }] });
  assert.equal(cart.items[0].price_cents, 9000); assert.equal(cart.items[0].line_cents, 18000); assert.equal(cart.items[1].ok, false); assert.doesNotMatch(JSON.stringify(cart), /cost|supplier|qty_milli/);
  const sug = await anon.ok("GET", "/public/suggest?q=alph"); assert.equal(sug.products[0].id, ids.a); assert.equal((await anon.ok("GET", `/public/suggest?q=${encodeURIComponent("කේක්")}`)).categories[0].slug, "cakes");
  const c = new Client(); await c.fails("BAD_LOGIN", "POST", "/customer/login", { mobile: "0771234567", pin: "000000" }); await c.ok("POST", "/customer/login", { mobile: "077 123 4567", pin: "482913" }); const me = await c.ok("GET", "/customer/me"); assert.ok(me.purchases.length > 0); assert.ok(!/cost|cogs/.test(JSON.stringify(me)));
  const g = new Client(); let last = 0; for (let i = 0; i < 7; i++) last = (await g.raw("POST", "/customer/login", { mobile: "0771234567", pin: "111111" })).status; assert.equal(last, 429);
});

test("drawer closes with a correct expected amount; books agree", async () => {
  await mgr.ok("POST", "/expenses", { idempotency_key: key(), category: "Electricity", amount_cents: 1000, method: "cash", business_date: day() });
  for (const c of [cash1, mgr]) {
    const cur = await c.ok("GET", "/cash/current"), exp = cur.session.opening_cents + cur.movements.reduce((a: number, m: J) => a + m.cents, 0), z = await c.ok("POST", "/cash/close", { counted_cents: exp + 500 }); assert.equal(z.expected_cents, exp);
  }
  await cash1.fails("NO_CASH_SESSION", "POST", "/sales", bill({ items: [{ product_id: ids.a, qty_milli: 1000 }], expected_total_cents: 9000, payments: cash(9000) }));
  const r = await owner.ok("GET", "/reports?branch=br_1"), s = r.summary; assert.equal(s.gross_profit, s.net_sales - s.cogs); assert.equal(s.net_profit, s.gross_profit + s.service_revenue - s.expenses - s.write_offs);
  assert.equal(r.methods.reduce((a: number, m: J) => a + m.cents, 0), s.net_sales); assert.equal(r.daily.reduce((a: number, d: J) => a + d.net_sales, 0), s.net_sales);
  const d = await owner.ok("GET", "/dashboard?branch=all"); assert.equal(d.today.net_sales, s.net_sales); const au = await owner.ok("GET", "/audit"); assert.ok(au.length > 20); assert.ok(!JSON.stringify(au).includes(PASS));
});
