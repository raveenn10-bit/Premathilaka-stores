import { z } from "zod";
import { costOf } from "../../money";
import { can } from "../auth";
import { addDays, all, bump, first, insert, insertMany, insertNumbered, leaveState, now, setting, stmt, today, tx, uid, update, type Row } from "../db";
import { AppError, bad, conflict, notFound } from "../error";
import { zBool, marks, route, zCents, zDate, zId, zKey, zMilli, zOpt, type Ctx } from "../http";
import { hideCost } from "./catalog";
import { cashMove, openSession, pickLots } from "./sales";

const mv = (c: Ctx, o: Row) => ({ id: uid(), at: now(), business_date: today(), user_id: c.user.id, ref_item_id: null, reason: null, cost_cents: null, ...o });
const signedQty = z.number().int().min(-1e10).max(1e10).refine((n) => n !== 0, "Enter a quantity");
const zE5 = z.number().int().min(0).max(1e13);

async function transferOf(c: Ctx) {
  const t = await first("SELECT * FROM stock_transfers WHERE id=?", c.params.id);
  if (!t || !(c.user.branches.includes(t.from_branch) || c.user.branches.includes(t.to_branch))) throw notFound("Transfer");
  return t;
}
const mustBe = (t: Row, status: string) => { if (t.status !== status) throw conflict(`This transfer is already ${t.status}.`, "STATE_CHANGED"); };
const mustReach = (c: Ctx, b: string) => { if (!c.user.branches.includes(b)) throw new AppError(403, "BRANCH_FORBIDDEN", "Staff at the other branch must do this step."); };

export const stockRoutes = [
  route("GET", "/stock", "inventory.view", async (c) => {
    const br = c.branches();
    return hideCost(c.user, await all(`SELECT p.id,p.sku,p.name,p.brand,p.pack_size,p.uom,p.min_stock_milli,p.status,b.id branch_id,b.name branch_name,COALESCE(i.qty_milli,0) qty_milli,
      (SELECT SUM(l.qty_milli*l.unit_cost_e5)/1000000 FROM stock_lots l WHERE l.branch_id=b.id AND l.product_id=p.id AND l.qty_milli>0) cost_cents,
      (SELECT MIN(l.expiry) FROM stock_lots l WHERE l.branch_id=b.id AND l.product_id=p.id AND l.qty_milli>0) next_expiry
      FROM products p JOIN branches b ON b.id IN (${marks(br.length)}) LEFT JOIN inventory_balances i ON i.branch_id=b.id AND i.product_id=p.id
      WHERE (p.status='approved' OR i.qty_milli>0) ORDER BY p.name`, ...br));
  }),
  route("GET", "/stock/lots", "inventory.view", async (c) => {
    const br = c.branches(), days = Math.min(730, Math.max(0, Number(c.q("days") ?? (await setting("pos")).expiry_alert_days ?? 30) || 0));
    const pid = c.q("product");
    return hideCost(c.user, await all(`SELECT l.*,p.name,p.sku,p.uom,b.name branch_name FROM stock_lots l JOIN products p ON p.id=l.product_id JOIN branches b ON b.id=l.branch_id WHERE l.branch_id IN (${marks(br.length)}) AND l.qty_milli>0
      AND (? IS NOT NULL AND l.product_id=? OR ? IS NULL AND l.expiry IS NOT NULL AND l.expiry<=?) ORDER BY l.expiry IS NULL,l.expiry LIMIT 500`, ...br, pid, pid, pid, addDays(today(), days)));
  }),
  route("GET", "/stock/movements", "inventory.view", async (c) => {
    const br = c.branches(), pid = c.q("product");
    return hideCost(c.user, await all(`SELECT m.*,p.name,p.sku,b.name branch_name,u.name user_name,l.batch_no FROM inventory_movements m JOIN products p ON p.id=m.product_id JOIN branches b ON b.id=m.branch_id JOIN stock_lots l ON l.id=m.lot_id LEFT JOIN users u ON u.id=m.user_id
      WHERE m.branch_id IN (${marks(br.length)}) AND (? IS NULL OR m.product_id=?) ORDER BY m.at DESC,m.rowid DESC LIMIT 500`, ...br, pid, pid));
  }),
  route("POST", "/stock/adjustments", "inventory.adjust", z.object({
    product_id: zId, kind: z.enum(["adjustment", "damaged", "expired"]), qty_milli: signedQty, lot_id: zId.nullish(), unit_cost_e5: zE5.nullish(), batch_no: zOpt(40), expiry: zDate.nullish(), reason: z.string().trim().min(3, "Give a reason").max(300), idempotency_key: zKey,
  }), async (c) => {
    const b = c.body, branch = c.branch();
    if (b.kind !== "adjustment" && b.qty_milli > 0) throw bad("Damaged and expired stock must reduce the quantity.");
    const guard = leaveState("adjustment", b.idempotency_key, "new", "done", c.user.id);
    const log = c.audit("stock.adjust", "product", b.product_id, { kind: b.kind, qty_milli: b.qty_milli, reason: b.reason }, branch);
    if (b.qty_milli > 0) {
      const lot = uid();
      await tx([guard, insert("stock_lots", { id: lot, branch_id: branch, product_id: b.product_id, batch_no: b.batch_no, expiry: b.expiry ?? null, unit_cost_e5: b.unit_cost_e5 ?? null, source: "adjustment", source_id: null, created_at: now() }),
        insert("inventory_movements", mv(c, { branch_id: branch, product_id: b.product_id, lot_id: lot, kind: "adjustment", qty_milli: b.qty_milli, cost_cents: b.unit_cost_e5 == null ? null : costOf(b.unit_cost_e5, b.qty_milli), ref_id: null, reason: b.reason })), log]);
      return;
    }
    const { short, take } = await pickLots(branch, new Map([[b.product_id, -b.qty_milli]]), { expired: true, lotId: b.lot_id ?? undefined });
    if (short.length) throw conflict(`Only ${short[0].available / 1000} in stock.`, "OUT_OF_STOCK");
    await tx([guard, insertMany("inventory_movements", take(b.product_id, -b.qty_milli).map((t) => mv(c, { branch_id: branch, product_id: b.product_id, lot_id: t.lot.id, kind: b.kind, qty_milli: -t.qty, cost_cents: t.lot.unit_cost_e5 == null ? null : costOf(t.lot.unit_cost_e5, t.qty), ref_id: null, reason: b.reason }))), log]);
  }),
  route("POST", "/stock/opening", "inventory.adjust", z.object({ idempotency_key: zKey, items: z.array(z.object({ sku: z.string().trim().min(1), qty_milli: zMilli, unit_cost_e5: zE5.nullish(), batch_no: zOpt(40), expiry: zDate.nullish() })).min(1).max(1000) }), async (c) => {
    const branch = c.branch(), b = c.body;
    const prods = await all("SELECT id,sku FROM products WHERE sku IN (SELECT value FROM json_each(?))", JSON.stringify(b.items.map((i) => i.sku.toUpperCase())));
    const m = new Map(prods.map((p) => [p.sku.toLowerCase(), p.id]));
    const missing = b.items.filter((i) => !m.has(i.sku.toLowerCase())).map((i) => i.sku);
    if (missing.length) throw bad(`Unknown product IDs: ${missing.slice(0, 10).join(", ")}`, "UNKNOWN_SKU", missing);
    const already = await all("SELECT DISTINCT p.sku FROM inventory_movements v JOIN products p ON p.id=v.product_id WHERE v.branch_id=? AND v.product_id IN (SELECT value FROM json_each(?))", branch, JSON.stringify([...m.values()]));
    if (already.length) throw conflict(`These products already have stock history here; use an adjustment instead: ${already.slice(0, 10).map((r) => r.sku).join(", ")}`, "HAS_HISTORY");
    const lots = b.items.map((i) => ({ id: uid(), branch_id: branch, product_id: m.get(i.sku.toLowerCase()), batch_no: i.batch_no, expiry: i.expiry ?? null, unit_cost_e5: i.unit_cost_e5 ?? null, source: "opening", source_id: null, created_at: now() }));
    await tx([leaveState("opening", b.idempotency_key, "new", "done", c.user.id), insertMany("stock_lots", lots),
      insertMany("inventory_movements", lots.map((l, i) => mv(c, { branch_id: branch, product_id: l.product_id, lot_id: l.id, kind: "opening", qty_milli: b.items[i].qty_milli, cost_cents: l.unit_cost_e5 == null ? null : costOf(l.unit_cost_e5, b.items[i].qty_milli), ref_id: null, reason: "Opening stock" }))),
      c.audit("stock.opening", "branch", branch, { items: lots.length }, branch)]);
    return { items: lots.length };
  }),

  // Transfers: request -> approve -> dispatch (stock leaves) -> receive (stock arrives)
  route("GET", "/transfers", "inventory.view|transfers.manage", (c) => { const br = c.branches(); return all(`SELECT t.*,a.name from_name,z.name to_name,u.name created_by_name,(SELECT COUNT(*) FROM stock_transfer_items i WHERE i.transfer_id=t.id) items FROM stock_transfers t JOIN branches a ON a.id=t.from_branch JOIN branches z ON z.id=t.to_branch JOIN users u ON u.id=t.created_by
    WHERE t.from_branch IN (${marks(br.length)}) OR t.to_branch IN (${marks(br.length)}) ORDER BY t.created_at DESC LIMIT 200`, ...br, ...br); }),
  route("GET", "/transfers/:id", "inventory.view|transfers.manage", async (c) => { const t = await transferOf(c); return { ...t, items: await all("SELECT i.*,p.name,p.sku,p.uom FROM stock_transfer_items i JOIN products p ON p.id=i.product_id WHERE transfer_id=?", t.id), events: await all("SELECT e.*,u.name user_name FROM state_events e LEFT JOIN users u ON u.id=e.user_id WHERE entity='transfer' AND entity_id=? ORDER BY at", t.id) }; }),
  route("POST", "/transfers", "transfers.manage", z.object({ from_branch: zId, to_branch: zId, note: zOpt(), items: z.array(z.object({ product_id: zId, qty_milli: zMilli })).min(1).max(300) }), async (c) => {
    const b = c.body, id = uid();
    if (b.from_branch === b.to_branch) throw bad("Choose two different branches.");
    if (!c.user.branches.includes(b.from_branch) && !c.user.branches.includes(b.to_branch)) throw new AppError(403, "BRANCH_FORBIDDEN", "You don't have access to these branches.");
    await tx([bump("*", "transfer"), insertNumbered("stock_transfers", "transfer_no", "TR", "*", "transfer", { id, from_branch: b.from_branch, to_branch: b.to_branch, note: b.note, created_by: c.user.id, created_at: now(), updated_at: now() }),
      insertMany("stock_transfer_items", b.items.map((i) => ({ id: uid(), transfer_id: id, ...i }))), c.audit("transfer.request", "transfer", id, undefined, b.from_branch)]);
    return { id };
  }),
  route("POST", "/transfers/:id/approve", "transfers.approve", async (c) => { const t = await transferOf(c); mustBe(t, "requested"); mustReach(c, t.from_branch); await tx([leaveState("transfer", t.id, "requested", "approved", c.user.id), update("stock_transfers", t.id, { status: "approved", updated_at: now() }), c.audit("transfer.approve", "transfer", t.id, undefined, t.from_branch)]); }),
  route("POST", "/transfers/:id/cancel", "transfers.manage", async (c) => { const t = await transferOf(c); if (!["requested", "approved"].includes(t.status)) mustBe(t, "requested"); await tx([leaveState("transfer", t.id, t.status, "cancelled", c.user.id), update("stock_transfers", t.id, { status: "cancelled", updated_at: now() }), c.audit("transfer.cancel", "transfer", t.id, undefined, t.from_branch)]); }),
  route("POST", "/transfers/:id/dispatch", "transfers.manage", async (c) => {
    const t = await transferOf(c); mustBe(t, "approved"); mustReach(c, t.from_branch);
    const items = await all("SELECT i.*,p.name FROM stock_transfer_items i JOIN products p ON p.id=i.product_id WHERE transfer_id=?", t.id);
    const { short, take } = await pickLots(t.from_branch, new Map(items.map((i) => [i.product_id, i.qty_milli])));
    if (short.length) throw conflict(`Not enough stock: ${short.map((s) => items.find((i) => i.product_id === s.product_id)!.name).join(", ")}.`, "OUT_OF_STOCK", short);
    const moves = items.flatMap((i) => take(i.product_id, i.qty_milli).map((x) => mv(c, { branch_id: t.from_branch, product_id: i.product_id, lot_id: x.lot.id, kind: "transfer_out", qty_milli: -x.qty, cost_cents: x.lot.unit_cost_e5 == null ? null : costOf(x.lot.unit_cost_e5, x.qty), ref_id: t.id, ref_item_id: i.id })));
    await tx([leaveState("transfer", t.id, "approved", "dispatched", c.user.id), insertMany("inventory_movements", moves), update("stock_transfers", t.id, { status: "dispatched", updated_at: now() }), c.audit("transfer.dispatch", "transfer", t.id, undefined, t.from_branch)]);
  }),
  route("POST", "/transfers/:id/receive", "transfers.manage", z.object({ items: z.array(z.object({ id: zId, received_milli: z.number().int().min(0) })) }), async (c) => {
    const t = await transferOf(c); mustBe(t, "dispatched"); mustReach(c, t.to_branch);
    const items = await all("SELECT * FROM stock_transfer_items WHERE transfer_id=?", t.id);
    const out = await all("SELECT m.ref_item_id,-m.qty_milli q,l.unit_cost_e5,l.batch_no,l.expiry FROM inventory_movements m JOIN stock_lots l ON l.id=m.lot_id WHERE m.ref_id=? AND m.kind='transfer_out' ORDER BY l.expiry IS NULL,l.expiry", t.id);
    const lots: Row[] = [], moves: Row[] = [], upd: D1PreparedStatement[] = [], short: Row[] = [];
    for (const i of items) {
      const r = c.body.items.find((x) => x.id === i.id);
      if (!r) throw bad("Enter the received quantity for every item.");
      if (r.received_milli > i.qty_milli) throw bad("Received quantity is more than was sent.");
      if (r.received_milli < i.qty_milli) short.push({ product_id: i.product_id, missing_milli: i.qty_milli - r.received_milli });
      upd.push(stmt("UPDATE stock_transfer_items SET received_milli=? WHERE id=?", r.received_milli, i.id));
      let left = r.received_milli;
      for (const o of out.filter((x) => x.ref_item_id === i.id)) {
        const n = Math.min(left, o.q); if (n <= 0) break; left -= n;
        const lot = uid();
        lots.push({ id: lot, branch_id: t.to_branch, product_id: i.product_id, batch_no: o.batch_no, expiry: o.expiry, unit_cost_e5: o.unit_cost_e5, source: "transfer", source_id: t.id, created_at: now() });
        moves.push(mv(c, { branch_id: t.to_branch, product_id: i.product_id, lot_id: lot, kind: "transfer_in", qty_milli: n, cost_cents: o.unit_cost_e5 == null ? null : costOf(o.unit_cost_e5, n), ref_id: t.id, ref_item_id: i.id }));
      }
    }
    await tx([leaveState("transfer", t.id, "dispatched", "received", c.user.id), insertMany("stock_lots", lots), insertMany("inventory_movements", moves), ...upd, update("stock_transfers", t.id, { status: "received", updated_at: now() }), c.audit("transfer.receive", "transfer", t.id, { short }, t.to_branch)]);
    return { short };
  }),

  // Suppliers and purchasing
  route("GET", "/suppliers", "purchasing.manage|purchasing.view|products.manage", () => all("SELECT s.*,(SELECT COUNT(*) FROM products p WHERE p.supplier_id=s.id) products FROM suppliers s ORDER BY s.name")),
  ...["POST", "PATCH"].map((m) => route(m, m === "POST" ? "/suppliers" : "/suppliers/:id", "purchasing.manage", z.object({ name: z.string().trim().min(1).max(120), contact: zOpt(80), phone: zOpt(30), email: zOpt(120), address: zOpt(), notes: zOpt(500), is_active: zBool.default(true) }), async (c) => { const id = m === "POST" ? uid() : c.params.id; await tx([m === "POST" ? insert("suppliers", { id, ...c.body, created_at: now() }) : update("suppliers", id, c.body), c.audit("supplier.save", "supplier", id)]); return { id }; })),
  route("GET", "/suppliers/:id/ledger", "purchasing.manage|purchasing.view", (c) => all(`SELECT l.*,b.name branch_name,u.name user_name FROM supplier_ledger l JOIN branches b ON b.id=l.branch_id LEFT JOIN users u ON u.id=l.user_id WHERE l.supplier_id=? AND l.branch_id IN (${marks(c.user.branches.length)}) ORDER BY l.at DESC LIMIT 300`, c.params.id, ...c.user.branches)),
  route("POST", "/suppliers/:id/payments", "suppliers.pay", z.object({ amount_cents: zCents.min(1), method: z.enum(["cash", "card", "bank_transfer", "cheque"]), note: zOpt(), idempotency_key: zKey }), async (c) => {
    const b = c.body, branch = c.branch(), id = uid(), s = b.method === "cash" ? await openSession(c.user.id, branch) : null;
    await tx([insert("supplier_ledger", { id, supplier_id: c.params.id, branch_id: branch, at: now(), business_date: today(), kind: "payment", amount_cents: -b.amount_cents, method: b.method, ref_id: null, note: b.note, idempotency_key: b.idempotency_key, user_id: c.user.id }), s ? cashMove(s, "supplier_payment", -b.amount_cents, id, c.user.id) : null, c.audit("supplier.payment", "supplier", c.params.id, { amount_cents: b.amount_cents }, branch)]);
  }),
  route("POST", "/suppliers/:id/returns", "purchasing.manage", z.object({ idempotency_key: zKey, credit_cents: zCents, reason: z.string().trim().min(3).max(300), items: z.array(z.object({ product_id: zId, qty_milli: zMilli, lot_id: zId.nullish() })).min(1).max(100) }), async (c) => {
    const b = c.body, branch = c.branch(), id = uid();
    if (new Set(b.items.map((i) => i.product_id)).size !== b.items.length) throw bad("List each product once.");
    const moves: Row[] = [];
    for (const i of b.items) {
      const { short, take } = await pickLots(branch, new Map([[i.product_id, i.qty_milli]]), { expired: true, lotId: i.lot_id ?? undefined });
      if (short.length) throw conflict("Not enough stock to return.", "OUT_OF_STOCK", short);
      for (const t of take(i.product_id, i.qty_milli)) moves.push(mv(c, { branch_id: branch, product_id: i.product_id, lot_id: t.lot.id, kind: "supplier_return", qty_milli: -t.qty, cost_cents: t.lot.unit_cost_e5 == null ? null : costOf(t.lot.unit_cost_e5, t.qty), ref_id: id, reason: b.reason }));
    }
    await tx([leaveState("supplier_return", b.idempotency_key, "new", "done", c.user.id), insertMany("inventory_movements", moves), b.credit_cents ? insert("supplier_ledger", { id, supplier_id: c.params.id, branch_id: branch, at: now(), business_date: today(), kind: "return", amount_cents: -b.credit_cents, method: null, ref_id: id, note: b.reason, idempotency_key: null, user_id: c.user.id }) : null, c.audit("supplier.return", "supplier", c.params.id, { credit_cents: b.credit_cents, items: b.items.length }, branch)]);
  }),
  route("GET", "/purchase-orders", "purchasing.manage|purchasing.view", async (c) => { const br = c.branches(); const o = await all(`SELECT o.*,s.name supplier_name,b.name branch_name FROM purchase_orders o JOIN suppliers s ON s.id=o.supplier_id JOIN branches b ON b.id=o.branch_id WHERE o.branch_id IN (${marks(br.length)}) ORDER BY o.created_at DESC LIMIT 200`, ...br); const it = await all("SELECT i.*,p.name,p.sku FROM purchase_order_items i JOIN products p ON p.id=i.product_id WHERE po_id IN (SELECT value FROM json_each(?))", JSON.stringify(o.map((x) => x.id))); return o.map((x) => ({ ...x, items: it.filter((i) => i.po_id === x.id) })); }),
  route("POST", "/purchase-orders", "purchasing.manage", z.object({ supplier_id: zId, expected_on: zDate.nullish(), note: zOpt(), items: z.array(z.object({ product_id: zId, qty_milli: zMilli, unit_cost_e5: zE5.nullish() })).min(1).max(300) }), async (c) => {
    const b = c.body, id = uid(), branch = c.branch();
    await tx([bump("*", "po"), insertNumbered("purchase_orders", "po_no", "PO", "*", "po", { id, branch_id: branch, supplier_id: b.supplier_id, expected_on: b.expected_on ?? null, note: b.note, created_by: c.user.id, created_at: now() }), insertMany("purchase_order_items", b.items.map((i) => ({ id: uid(), po_id: id, product_id: i.product_id, qty_milli: i.qty_milli, unit_cost_e5: i.unit_cost_e5 ?? null }))), c.audit("po.create", "purchase_order", id, undefined, branch)]);
    return { id };
  }),
  route("POST", "/purchase-orders/:id/cancel", "purchasing.manage", async (c) => { const o = await first("SELECT * FROM purchase_orders WHERE id=?", c.params.id); if (!o || !c.user.branches.includes(o.branch_id)) throw notFound("Purchase order"); if (o.status !== "open") throw conflict(`This order is already ${o.status}.`); await tx([leaveState("po", o.id, "open", "cancelled", c.user.id), update("purchase_orders", o.id, { status: "cancelled" }), c.audit("po.cancel", "purchase_order", o.id, undefined, o.branch_id)]); }),
  route("GET", "/purchases", "purchasing.manage|purchasing.view", (c) => { const br = c.branches(); return all(`SELECT i.*,s.name supplier_name,b.name branch_name,u.name created_by_name FROM purchase_invoices i JOIN suppliers s ON s.id=i.supplier_id JOIN branches b ON b.id=i.branch_id JOIN users u ON u.id=i.created_by WHERE i.branch_id IN (${marks(br.length)}) ORDER BY i.created_at DESC LIMIT 300`, ...br); }),
  route("GET", "/purchases/:id", "purchasing.manage|purchasing.view", async (c) => { const i = await first("SELECT i.*,s.name supplier_name FROM purchase_invoices i JOIN suppliers s ON s.id=i.supplier_id WHERE i.id=?", c.params.id); if (!i || !c.user.branches.includes(i.branch_id)) throw notFound("Purchase"); return { ...i, items: await all("SELECT x.*,p.name,p.sku FROM purchase_items x JOIN products p ON p.id=x.product_id WHERE x.invoice_id=?", i.id) }; }),
  route("POST", "/purchases", "purchasing.manage", z.object({
    idempotency_key: zKey, supplier_id: zId, supplier_invoice_no: zOpt(60), invoice_date: zDate, po_id: zId.nullish(), note: zOpt(),
    items: z.array(z.object({ product_id: zId, pack_label: z.string().trim().min(1).max(30), units_per_pack: z.number().int().min(1).max(100000), pack_qty_milli: zMilli, free_units_milli: z.number().int().min(0).default(0), line_total_cents: zCents, batch_no: zOpt(40), expiry: zDate.nullish() })).min(1).max(300),
  }), async (c) => {
    const b = c.body, branch = c.branch(), id = uid(), at = now(), day = today();
    const prior = await first("SELECT id FROM purchase_invoices WHERE idempotency_key=?", b.idempotency_key);
    if (prior) return { id: prior.id, replayed: true };
    if (b.po_id) { const o = await first("SELECT * FROM purchase_orders WHERE id=?", b.po_id); if (!o || o.branch_id !== branch || o.supplier_id !== b.supplier_id) throw bad("That purchase order is for another branch or supplier."); if (o.status !== "open") throw conflict(`This order is already ${o.status}.`); }
    const lots: Row[] = [], moves: Row[] = [], items: Row[] = [];
    for (const i of b.items) {
      const units = i.pack_qty_milli * i.units_per_pack + i.free_units_milli, lot = uid(), iid = uid();
      // Free units share the invoice cost, so margins reflect what each unit really cost.
      const cost = Math.round((i.line_total_cents * 1e6) / units);
      lots.push({ id: lot, branch_id: branch, product_id: i.product_id, batch_no: i.batch_no, expiry: i.expiry ?? null, unit_cost_e5: cost, source: "purchase", source_id: id, created_at: at });
      moves.push(mv(c, { branch_id: branch, product_id: i.product_id, lot_id: lot, kind: "purchase", qty_milli: units, cost_cents: i.line_total_cents, ref_id: id, ref_item_id: iid }));
      items.push({ id: iid, invoice_id: id, product_id: i.product_id, pack_label: i.pack_label, units_per_pack: i.units_per_pack, pack_qty_milli: i.pack_qty_milli, free_units_milli: i.free_units_milli, line_total_cents: i.line_total_cents, unit_cost_e5: cost, batch_no: i.batch_no, expiry: i.expiry ?? null, lot_id: lot });
    }
    const total = b.items.reduce((a, i) => a + i.line_total_cents, 0);
    await tx([bump(branch, "grn"), insertNumbered("purchase_invoices", "grn_no", `GRN-${branch === "br_1" ? "1" : branch === "br_2" ? "2" : branch.slice(0, 4)}-`, branch, "grn", { id, branch_id: branch, supplier_id: b.supplier_id, supplier_invoice_no: b.supplier_invoice_no, invoice_date: b.invoice_date, po_id: b.po_id ?? null, total_cents: total, note: b.note, idempotency_key: b.idempotency_key, business_date: day, created_by: c.user.id, created_at: at }),
      insertMany("purchase_items", items), insertMany("stock_lots", lots), insertMany("inventory_movements", moves),
      stmt("UPDATE products SET ref_cost_e5=(SELECT json_extract(value,'$.c') FROM json_each(?1) WHERE json_extract(value,'$.p')=products.id),updated_at=?2 WHERE id IN (SELECT json_extract(value,'$.p') FROM json_each(?1))", JSON.stringify(items.map((i) => ({ p: i.product_id, c: i.unit_cost_e5 }))), at),
      total ? insert("supplier_ledger", { id: uid(), supplier_id: b.supplier_id, branch_id: branch, at, business_date: day, kind: "invoice", amount_cents: total, method: null, ref_id: id, note: b.supplier_invoice_no, idempotency_key: null, user_id: c.user.id }) : null,
      b.po_id ? leaveState("po", b.po_id, "open", "received", c.user.id) : null, b.po_id ? update("purchase_orders", b.po_id, { status: "received" }) : null,
      c.audit("purchase.receive", "purchase", id, { total_cents: total, items: items.length }, branch)]);
    return { id };
  }),
];
export const seesCost = (c: Ctx) => can(c.user, "cost.view");
