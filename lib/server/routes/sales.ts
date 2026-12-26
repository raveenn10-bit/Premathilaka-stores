import { z } from "zod";
import { allocate, costOf, cumulativeShare, earnedPoints, lineGross } from "../../money";
import { can, randomToken, sha256 } from "../auth";
import { all, bump, first, insert, insertMany, insertNumbered, leaveState, now, run, setting, stmt, today, tx, uid, addDays, type Row } from "../db";
import { AppError, bad, conflict, notFound, translate } from "../error";
import { zBool, approvalSchema, authorise, marks, route, zCents, zDate, zId, zKey, zMilli, zOpt, type Ctx } from "../http";
import { expirePoints, loyaltyRule, multipliers } from "./loyalty";

export async function openSession(userId: string, branch: string) {
  const s = await first<{ id: string }>("SELECT id FROM cash_sessions WHERE user_id=? AND branch_id=? AND closed_at IS NULL", userId, branch);
  if (!s) throw conflict("Open your cash drawer before taking or paying out money.", "NO_CASH_SESSION");
  return s.id;
}
export const cashMove = (session: string, kind: string, cents: number, ref: string | null, user: string, note: string | null = null) =>
  cents === 0 ? null : insert("cash_movements", { id: uid(), session_id: session, at: now(), kind, amount_cents: cents, ref_id: ref, note, user_id: user });

/** First-expiring lot first; lots without an expiry last. */
export async function pickLots(branch: string, need: Map<string, number>, opts: { expired?: boolean; lotId?: string } = {}) {
  const ids = [...need.keys()];
  const lots = await all(`SELECT l.id,l.product_id,l.qty_milli,l.unit_cost_e5,l.batch_no,l.expiry FROM stock_lots l WHERE l.branch_id=? AND l.qty_milli>0
    AND l.product_id IN (SELECT value FROM json_each(?)) AND (?=1 OR l.expiry IS NULL OR l.expiry>=?) AND (? IS NULL OR l.id=?)
    ORDER BY l.expiry IS NULL, l.expiry, l.created_at, l.id`, branch, JSON.stringify(ids), opts.expired ? 1 : 0, today(), opts.lotId ?? null, opts.lotId ?? null);
  const left = new Map(lots.map((l) => [l.id as string, l.qty_milli as number]));
  const short: { product_id: string; available: number }[] = [];
  for (const [p, n] of need) {
    const have = lots.filter((l) => l.product_id === p).reduce((a, l) => a + l.qty_milli, 0);
    if (have < n) short.push({ product_id: p, available: have });
  }
  const take = (productId: string, qty: number) => {
    const out: { lot: Row; qty: number }[] = [];
    for (const l of lots) {
      if (l.product_id !== productId || qty <= 0) continue;
      const n = Math.min(qty, left.get(l.id)!);
      if (n > 0) { out.push({ lot: l, qty: n }); left.set(l.id, left.get(l.id)! - n); qty -= n; }
    }
    return out;
  };
  return { short, take };
}

const saleSchema = z.object({
  idempotency_key: zKey,
  items: z.array(z.object({
    product_id: zId, pack_id: zId.nullish(), qty_milli: zMilli, price_level: z.enum(["retail", "wholesale"]).default("retail"),
    custom_price_cents: zCents.min(1).nullish(), discount_cents: zCents.default(0),
  })).min(1, "The bill is empty").max(300),
  bill_discount_cents: zCents.default(0), customer_id: zId.nullish(), points_redeem: z.number().int().min(0).default(0),
  payments: z.array(z.object({ method: z.enum(["cash", "card", "bank_transfer", "credit"]), amount_cents: zCents.min(1), reference: zOpt(80) })).max(8),
  cash_received_cents: zCents.nullish(), expected_total_cents: zCents, note: zOpt(), approval: approvalSchema,
});

async function createSale(c: Ctx<z.output<typeof saleSchema>>, attempt = 0): Promise<unknown> {
  const b = c.body, branch = c.branch(), day = today();
  const hash = await sha256(JSON.stringify({ ...b, approval: undefined, branch }));
  const prior = await first("SELECT id,request_hash,user_id FROM sales WHERE idempotency_key=?", b.idempotency_key);
  if (prior) {
    if (prior.request_hash !== hash || prior.user_id !== c.user.id) throw conflict("This bill key was already used for a different bill.", "IDEMPOTENCY_MISMATCH");
    return { ...(await receipt(prior.id)), replayed: true };
  }
  const session = await openSession(c.user.id, branch);
  const ids = JSON.stringify([...new Set(b.items.map((i) => i.product_id))]);
  const [products, packs, promos, pos, tax, br] = await Promise.all([
    all("SELECT p.id,p.name,p.name_si,COALESCE((SELECT x.retail_cents FROM branch_prices x WHERE x.branch_id=? AND x.item_id=p.id),p.retail_cents) retail_cents,p.wholesale_cents,p.mrp_cents,p.status,p.is_active,p.uom FROM products p WHERE p.id IN (SELECT value FROM json_each(?))", branch, ids),
    all("SELECT k.id,k.product_id,k.label,k.units,k.mrp_cents,k.wholesale_cents,COALESCE((SELECT x.retail_cents FROM branch_prices x WHERE x.branch_id=? AND x.item_id=k.id),k.retail_cents) retail_cents FROM product_packs k WHERE k.is_active=1 AND k.product_id IN (SELECT value FROM json_each(?))", branch, ids),
    all("SELECT * FROM promotions WHERE is_approved=1 AND starts_on<=? AND ends_on>=? AND (branch_id IS NULL OR branch_id=?) AND product_id IN (SELECT value FROM json_each(?))", day, day, branch, ids),
    setting("pos"), setting("tax"), first("SELECT invoice_prefix FROM branches WHERE id=?", branch),
  ]);
  const byId = new Map(products.map((p) => [p.id, p]));
  const saleId = uid(), at = now();
  let gross = 0, lineDisc = 0, listGross = 0, customUsed = false, wholesaleUsed = false, bonus = 0;
  const lines = b.items.map((i) => {
    const p = byId.get(i.product_id);
    if (!p || p.status !== "approved" || !p.is_active) throw conflict(`${p?.name ?? "A product"} is not available for sale.`, "PRODUCT_INACTIVE");
    const pack = i.pack_id ? packs.find((x) => x.id === i.pack_id && x.product_id === p.id) : null;
    if (i.pack_id && !pack) throw conflict(`That pack of ${p.name} is not available.`, "PRODUCT_INACTIVE");
    if ((pack || !["kg", "g", "l", "ml", "m"].includes(p.uom)) && i.qty_milli % 1000) throw bad(`${p.name} is sold in whole units.`, "WHOLE_UNITS");
    const src = pack ?? p;
    const list = i.price_level === "wholesale" ? src.wholesale_cents : src.retail_cents;
    if (list == null) throw conflict(`${p.name} has no ${i.price_level} price${pack ? ` for ${pack.label}` : ""}.`, "NO_PRICE");
    if (i.price_level === "wholesale") wholesaleUsed = true;
    const promo = !pack && i.price_level === "retail" ? promos.filter((x) => x.product_id === p.id).sort((a, z2) => (a.price_cents ?? 1e15) - (z2.price_cents ?? 1e15))[0] : null;
    let price = promo?.price_cents != null ? Math.min(list, promo.price_cents) : list;
    if (i.custom_price_cents != null && i.custom_price_cents !== price) {
      if (src.mrp_cents && i.custom_price_cents > src.mrp_cents) throw bad(`${p.name} cannot be sold above its MRP.`, "ABOVE_MRP");
      price = i.custom_price_cents; customUsed = true;
    }
    if (promo) bonus += promo.bonus_points * Math.floor(i.qty_milli / 1000);
    const g = lineGross(price, i.qty_milli);
    if (i.discount_cents > g) throw bad(`Discount on ${p.name} is more than its price.`);
    gross += g; lineDisc += i.discount_cents; listGross += lineGross(list, i.qty_milli);
    return { id: uid(), sale_id: saleId, product_id: p.id, pack_id: pack?.id ?? null, name: p.name, name_si: p.name_si, pack_label: pack?.label ?? null, units_per_pack: pack?.units ?? 1,
      qty_milli: i.qty_milli, list_price_cents: list, mrp_cents: src.mrp_cents, unit_price_cents: price, price_level: i.price_level, promotion_id: promo?.id ?? null, gross_cents: g, discount_cents: i.discount_cents, net_cents: g - i.discount_cents, cogs_cents: null as number | null };
  });
  const sub = gross - lineDisc;
  if (b.bill_discount_cents > sub) throw bad("Bill discount is more than the bill.");
  const total = sub - b.bill_discount_cents;
  if (total !== b.expected_total_cents) throw conflict("Prices changed since this bill was started. Review the updated total.", "TOTAL_CHANGED", { total_cents: total });
  allocate(b.bill_discount_cents, lines.map((l) => l.net_cents)).forEach((d, n) => { lines[n].net_cents -= d; });

  const approvers: (string | null)[] = [];
  const manual = lineDisc + b.bill_discount_cents;
  if (manual > 0) {
    if (!can(c.user, "pos.discount")) throw new AppError(403, "FORBIDDEN", "You cannot give discounts.");
    if (manual * 100 > gross * (pos.max_cashier_discount_pct ?? 0)) approvers.push(await authorise(c, "pos.discount_unlimited", branch, b.approval));
  }
  if (customUsed || wholesaleUsed) approvers.push(await authorise(c, "pos.custom_price", branch, b.approval));

  // Loyalty
  const rule = await loyaltyRule();
  let pointsValue = 0, cust: Row | null = null;
  if (b.customer_id) {
    cust = await first("SELECT * FROM customers WHERE id=? AND is_active=1", b.customer_id);
    if (!cust) throw notFound("Customer");
  }
  if (b.points_redeem > 0) {
    if (!cust) throw bad("Choose a customer before redeeming points.");
    if (!rule.approved || !rule.redeem_cents_per_point) throw conflict("The owner has not approved points redemption yet.", "LOYALTY_OFF");
    if (b.points_redeem < rule.min_redeem_points) throw bad(`At least ${rule.min_redeem_points} points are needed to redeem.`);
    await expirePoints(cust.id);
    pointsValue = b.points_redeem * rule.redeem_cents_per_point;
    if (pointsValue > Math.floor((total * rule.max_redeem_pct) / 100)) throw bad("That is more points than this bill allows.", "TOO_MANY_POINTS");
  }
  const due = total - pointsValue;
  const paid = b.payments.reduce((a, p) => a + p.amount_cents, 0);
  if (paid !== due) throw bad("Payments do not add up to the amount due.", "PAYMENT_MISMATCH", { due_cents: due });
  const sum = (m: string) => b.payments.filter((p) => p.method === m).reduce((a, p) => a + p.amount_cents, 0);
  const cash = sum("cash"), credit = sum("credit");
  const received = cash ? (b.cash_received_cents ?? cash) : null;
  if (received != null && received < cash) throw bad("Cash received is less than the cash amount.");
  if (credit) {
    if (!cust) throw bad("Credit sales need a registered customer.");
    approvers.push(await authorise(c, "pos.credit", branch, b.approval));
  }
  const earnBase = rule.earn_on_credit ? due : due - credit;
  const earned = cust ? earnedPoints(rule, earnBase, await multipliers(cust, rule, day)) : 0;
  const bonusEarned = cust && rule.approved ? bonus : 0;
  const expires = rule.expiry_days ? addDays(day, rule.expiry_days) : null;

  // Stock
  const need = new Map<string, number>();
  for (const l of lines) need.set(l.product_id, (need.get(l.product_id) ?? 0) + l.qty_milli * l.units_per_pack);
  const { short, take } = await pickLots(branch, need, { expired: pos.block_expired === false });
  if (short.length) throw conflict(`Not enough stock: ${short.map((s) => `${byId.get(s.product_id)!.name} (${s.available / 1000} left)`).join(", ")}.`, "OUT_OF_STOCK", short);
  let cogs = 0, incomplete = false;
  const moves: Row[] = [];
  for (const l of lines) {
    let c1: number | null = 0;
    for (const t of take(l.product_id, l.qty_milli * l.units_per_pack)) {
      const cost = t.lot.unit_cost_e5 == null ? null : costOf(t.lot.unit_cost_e5, t.qty);
      c1 = cost == null || c1 == null ? null : c1 + cost;
      moves.push({ id: uid(), at, business_date: day, branch_id: branch, product_id: l.product_id, lot_id: t.lot.id, kind: "sale", qty_milli: -t.qty, cost_cents: cost, ref_id: saleId, ref_item_id: l.id, reason: null, user_id: c.user.id });
    }
    l.cogs_cents = c1;
    if (c1 == null) incomplete = true; else cogs += c1;
  }
  const taxCents = tax.enabled && tax.rate_bp > 0 ? Math.round((total * tax.rate_bp) / (10000 + tax.rate_bp)) : 0;
  const lt = (kind: string, points: number, exp: string | null) => points === 0 ? null : insert("loyalty_transactions", {
    id: uid(), customer_id: cust!.id, branch_id: branch, at, kind, points, expires_on: exp, ref_id: saleId, reason: null, user_id: c.user.id, unique_key: `sale:${saleId}:${kind}` });
  try {
    await tx([
      bump(branch, "sale"),
      insertNumbered("sales", "invoice_no", br!.invoice_prefix, branch, "sale", {
        id: saleId, public_token: randomToken(18), branch_id: branch, user_id: c.user.id, session_id: session, customer_id: cust?.id ?? null, at, business_date: day,
        gross_cents: gross, line_discount_cents: lineDisc, bill_discount_cents: b.bill_discount_cents, total_cents: total, tax_cents: taxCents, tax_label: taxCents ? tax.label : null,
        cogs_cents: cogs, cogs_incomplete: incomplete, points_redeemed: b.points_redeem, points_value_cents: pointsValue, points_earned: earned + bonusEarned,
        cash_received_cents: received, change_cents: received == null ? 0 : received - cash, approved_by: approvers.find(Boolean) ?? null, note: b.note, idempotency_key: b.idempotency_key, request_hash: hash }),
      cust ? stmt("UPDATE sales SET points_before=(SELECT points_balance FROM customers WHERE id=?) WHERE id=?", cust.id, saleId) : null,
      insertMany("sale_items", lines),
      insertMany("inventory_movements", moves),
      insertMany("payments", b.payments.map((p) => ({ id: uid(), sale_id: saleId, method: p.method, amount_cents: p.amount_cents, reference: p.reference }))),
      cashMove(session, "sale", cash, saleId, c.user.id),
      credit ? insert("customer_ledger", { id: uid(), customer_id: cust!.id, branch_id: branch, at, business_date: day, kind: "sale", amount_cents: credit, method: null, ref_id: saleId, idempotency_key: null, user_id: c.user.id }) : null,
      cust ? lt("redeem", -b.points_redeem, null) : null,
      cust ? lt("earn", earned, expires) : null,
      cust ? lt("bonus", bonusEarned, expires) : null,
      manual || customUsed || credit ? c.audit("sale.exception", "sale", saleId, { discount_cents: manual, custom_price: customUsed, credit_cents: credit, approved_by: approvers.find(Boolean) ?? null }, branch) : null,
    ]);
  } catch (e) {
    const t = translate(e);
    // Another till took the same lot, or this same bill arrived twice at once: re-read and decide again.
    if (attempt < 4 && t && (t.code === "STOCK_RACE" || t.code === "DUPLICATE")) return createSale(c, attempt + 1);
    throw e;
  }
  void listGross;
  return receipt(saleId);
}

/** Receipt view. Holds no purchase cost, so it is safe for cashiers and for the public link. */
export async function receipt(id: string) {
  const s = await first(`SELECT s.id,s.invoice_no,s.public_token,s.branch_id,s.at,s.business_date,s.gross_cents,s.line_discount_cents,s.bill_discount_cents,s.total_cents,s.tax_cents,s.tax_label,
    s.points_redeemed,s.points_value_cents,s.points_earned,s.points_before,s.cash_received_cents,s.change_cents,s.refunded_cents,s.note,s.customer_id,u.name cashier,c.name customer_name,c.customer_no,c.points_balance,
    b.name branch_name,b.code branch_code,b.address branch_address,b.phone branch_phone FROM sales s JOIN users u ON u.id=s.user_id JOIN branches b ON b.id=s.branch_id LEFT JOIN customers c ON c.id=s.customer_id WHERE s.id=?`, id);
  if (!s) throw notFound("Invoice");
  const [items, payments, refunds] = await Promise.all([
    all("SELECT i.id,i.product_id,p.sku,i.name,i.name_si,i.pack_label,i.units_per_pack,i.qty_milli,i.list_price_cents,i.mrp_cents,i.unit_price_cents,i.gross_cents,i.discount_cents,i.net_cents,i.returned_milli FROM sale_items i JOIN products p ON p.id=i.product_id WHERE i.sale_id=? ORDER BY i.rowid", id),
    all("SELECT method,amount_cents,reference FROM payments WHERE sale_id=?", id),
    all("SELECT refund_no,at,value_cents,money_cents,method,credit_cents,points_restored,points_reversed,reason FROM refunds WHERE sale_id=? ORDER BY at", id),
  ]);
  return { ...s, items, payments, refunds };
}

const refundSchema = z.object({
  idempotency_key: zKey, items: z.array(z.object({ sale_item_id: zId, qty_milli: zMilli, restock: zBool })).min(1),
  method: z.enum(["cash", "card", "bank_transfer"]), reason: z.string().trim().min(3, "Give a reason").max(300), approval: approvalSchema,
});

async function refund(c: Ctx<z.output<typeof refundSchema>>) {
  const b = c.body;
  const s = await first("SELECT * FROM sales WHERE id=?", c.params.id);
  if (!s) throw notFound("Invoice");
  if (!c.user.branches.includes(s.branch_id)) throw new AppError(403, "BRANCH_FORBIDDEN", "This invoice belongs to another branch.");
  const done = await first("SELECT id,sale_id FROM refunds WHERE idempotency_key=?", b.idempotency_key);
  if (done) { if (done.sale_id !== s.id) throw conflict("This refund key was already used.", "IDEMPOTENCY_MISMATCH"); return { ...(await receipt(s.id)), replayed: true }; }
  const approver = await authorise(c, "pos.refund", s.branch_id, b.approval);
  const [items, prev, prevItems, moves, creditPaid, br] = await Promise.all([
    all("SELECT * FROM sale_items WHERE sale_id=?", s.id), all("SELECT * FROM refunds WHERE sale_id=?", s.id),
    all("SELECT ri.* FROM refund_items ri JOIN refunds r ON r.id=ri.refund_id WHERE r.sale_id=?", s.id),
    all(`SELECT ref_item_id,lot_id,product_id,SUM(qty_milli) q,MAX(CASE WHEN kind='sale' THEN 1 ELSE 0 END) sold,
      (SELECT unit_cost_e5 FROM stock_lots l WHERE l.id=lot_id) cost FROM inventory_movements WHERE ref_id=? AND kind IN ('sale','return') GROUP BY ref_item_id,lot_id`, s.id),
    first("SELECT COALESCE(SUM(amount_cents),0) v FROM payments WHERE sale_id=? AND method='credit'", s.id),
    first("SELECT invoice_prefix FROM branches WHERE id=?", s.branch_id),
  ]);
  if (new Set(b.items.map((i) => i.sale_item_id)).size !== b.items.length) throw bad("List each item once.");
  const id = uid(), at = now(), day = today();
  let value = 0, cogsBack = 0;
  const newMoves: Row[] = [];
  const rows = b.items.map((r) => {
    const it = items.find((x) => x.id === r.sale_item_id);
    if (!it) throw notFound("Invoice item");
    if (it.pack_id && r.qty_milli % 1000) throw bad("Return whole packs.");
    const cum = it.returned_milli + r.qty_milli;
    if (cum > it.qty_milli) throw conflict(`Only ${(it.qty_milli - it.returned_milli) / 1000} of ${it.name} can still be returned.`, "ALREADY_RETURNED");
    const before = prevItems.filter((x) => x.sale_item_id === it.id).reduce((a, x) => a + x.value_cents, 0);
    const v = cumulativeShare(it.net_cents, cum, it.qty_milli) - before;
    value += v;
    if (r.restock) {
      let left = r.qty_milli * it.units_per_pack;
      for (const m of moves.filter((x) => x.ref_item_id === it.id && x.q < 0)) {
        const n = Math.min(left, -m.q);
        if (n <= 0) continue;
        const cost = m.cost == null ? null : costOf(m.cost, n);
        cogsBack += cost ?? 0; left -= n;
        newMoves.push({ id: uid(), at, business_date: day, branch_id: s.branch_id, product_id: it.product_id, lot_id: m.lot_id, kind: "return", qty_milli: n, cost_cents: cost, ref_id: s.id, ref_item_id: it.id, reason: b.reason, user_id: c.user.id });
      }
    }
    return { id: uid(), refund_id: id, sale_item_id: it.id, qty_milli: r.qty_milli, value_cents: v, restocked: r.restock };
  });
  const tot = (k: string) => prev.reduce((a, r) => a + r[k], 0);
  const allBack = items.every((i) => i.returned_milli + (b.items.find((r) => r.sale_item_id === i.id)?.qty_milli ?? 0) === i.qty_milli);
  const cum = s.refunded_cents + value;
  const share = (v: number) => (allBack ? v : s.total_cents ? cumulativeShare(v, cum, s.total_cents) : 0);
  const restore = Math.max(0, share(s.points_redeemed) - tot("points_restored"));
  const reverse = Math.max(0, share(s.points_earned) - tot("points_reversed"));
  const pointsValue = s.points_redeemed ? Math.round((restore * s.points_value_cents) / s.points_redeemed) : 0;
  const money = value - pointsValue;
  const creditPart = Math.min(money, creditPaid!.v - tot("credit_cents"));
  const payOut = money - creditPart;
  const session = b.method === "cash" && payOut > 0 ? await openSession(c.user.id, s.branch_id) : null;
  const loyal = (kind: string, points: number) => points === 0 || !s.customer_id ? null : insert("loyalty_transactions", {
    id: uid(), customer_id: s.customer_id, branch_id: s.branch_id, at, kind, points, expires_on: null, ref_id: id, reason: b.reason, user_id: c.user.id, unique_key: `refund:${id}:${kind}` });
  await tx([
    leaveState("sale_refund", s.id, `v${prev.length}`, `v${prev.length + 1}`, c.user.id),
    bump(s.branch_id, "refund"),
    insertNumbered("refunds", "refund_no", `${br!.invoice_prefix}R`, s.branch_id, "refund", {
      id, sale_id: s.id, branch_id: s.branch_id, user_id: c.user.id, approved_by: approver, at, business_date: day, value_cents: value, money_cents: payOut, method: payOut ? b.method : null, credit_cents: creditPart,
      points_restored: restore, points_value_cents: pointsValue, points_reversed: reverse, cogs_returned_cents: cogsBack, reason: b.reason, idempotency_key: b.idempotency_key }),
    insertMany("refund_items", rows),
    stmt("UPDATE sales SET refunded_cents=refunded_cents+? WHERE id=?", value, s.id),
    insertMany("inventory_movements", newMoves),
    session ? cashMove(session, "refund", -payOut, id, c.user.id) : null,
    creditPart ? insert("customer_ledger", { id: uid(), customer_id: s.customer_id, branch_id: s.branch_id, at, business_date: day, kind: "refund", amount_cents: -creditPart, method: null, ref_id: id, idempotency_key: null, user_id: c.user.id }) : null,
    loyal("redeem_reversal", restore), loyal("earn_reversal", -reverse),
    c.audit("sale.refund", "sale", s.id, { value_cents: value, reason: b.reason, approved_by: approver }, s.branch_id),
  ]);
  return { ...(await receipt(s.id)), refund_id: id };
}

/** Everything the till needs, without purchase costs. */
const posCatalogue = route("GET", "/pos/catalogue", "pos.sell", async (c) => {
  const branch = c.branch(), day = today();
  const [products, packs, categories, promos, pos, loyalty, session, tax] = await Promise.all([
    all(`SELECT p.id,p.sku,p.name,p.name_si,p.brand,p.pack_size,p.barcode,p.uom,p.category_id,p.mrp_cents,COALESCE((SELECT x.retail_cents FROM branch_prices x WHERE x.branch_id=? AND x.item_id=p.id),p.retail_cents) retail_cents,p.wholesale_cents,p.quick_add,
      COALESCE((SELECT SUM(l.qty_milli) FROM stock_lots l WHERE l.branch_id=? AND l.product_id=p.id AND l.qty_milli>0 AND (l.expiry IS NULL OR l.expiry>=?)),0) stock_milli,
      (SELECT r2_key FROM product_images i WHERE i.product_id=p.id AND i.status<>'rejected' ORDER BY i.status='approved' DESC,is_primary DESC LIMIT 1) image
      FROM products p WHERE p.is_active=1 AND p.status='approved' ORDER BY p.name`, branch, branch, day),
    all("SELECT k.id,k.product_id,k.label,k.units,k.barcode,k.mrp_cents,COALESCE((SELECT x.retail_cents FROM branch_prices x WHERE x.branch_id=? AND x.item_id=k.id),k.retail_cents) retail_cents,k.wholesale_cents FROM product_packs k JOIN products p ON p.id=k.product_id WHERE k.is_active=1 AND p.is_active=1", branch),
    all("SELECT id,name,name_si,icon FROM categories WHERE is_active=1 ORDER BY sort"),
    all("SELECT product_id,price_cents,name FROM promotions WHERE is_approved=1 AND price_cents IS NOT NULL AND starts_on<=? AND ends_on>=? AND (branch_id IS NULL OR branch_id=?)", day, day, branch),
    setting("pos"), loyaltyRule(), first("SELECT id,opened_at,opening_cents FROM cash_sessions WHERE user_id=? AND branch_id=? AND closed_at IS NULL", c.user.id, branch), setting("tax"),
  ]);
  return { products, packs, categories, promos, pos, loyalty, session, tax };
});

export const salesRoutes = [
  posCatalogue,
  route("POST", "/sales", "pos.sell", saleSchema, (c) => createSale(c)),
  route("GET", "/sales", "pos.sell|sales.view", async (c) => {
    const br = c.branches(), q = c.q("q")?.trim(), own = !can(c.user, "sales.view");
    const from = zDate.catch(today()).parse(c.q("from") ?? today()), to = zDate.catch(today()).parse(c.q("to") ?? today());
    return all(`SELECT s.id,s.invoice_no,s.at,s.business_date,s.total_cents,s.refunded_cents,s.branch_id,b.name branch_name,u.name cashier,c.name customer_name,
      (SELECT group_concat(DISTINCT method) FROM payments p WHERE p.sale_id=s.id) methods FROM sales s JOIN branches b ON b.id=s.branch_id JOIN users u ON u.id=s.user_id LEFT JOIN customers c ON c.id=s.customer_id
      WHERE s.branch_id IN (${marks(br.length)}) AND (?='' OR s.invoice_no LIKE ?) AND (?<>'' OR s.business_date BETWEEN ? AND ?) AND (?=0 OR s.user_id=? OR ?<>'') ORDER BY s.at DESC LIMIT 500`,
      ...br, q ?? "", `%${q ?? ""}%`, q ?? "", from, to, own ? 1 : 0, c.user.id, q ?? "");
  }),
  route("GET", "/sales/:id", "pos.sell|sales.view", async (c) => {
    const r = (await receipt(c.params.id)) as Row;
    if (!c.user.branches.includes(r.branch_id)) throw notFound("Invoice");
    // For the WhatsApp button. Staff only: the public bill page never carries it.
    if (r.customer_id) r.customer_mobile = (await first("SELECT mobile FROM customers WHERE id=?", r.customer_id))?.mobile ?? null;
    return r;
  }),
  route("POST", "/sales/:id/refunds", "pos.sell|pos.refund", refundSchema, refund),
  route("GET", "/held", "pos.sell", (c) => all("SELECT h.*,u.name user_name FROM held_bills h JOIN users u ON u.id=h.user_id WHERE h.branch_id=? ORDER BY h.created_at DESC", c.branch())),
  route("POST", "/held", "pos.sell", z.object({ label: z.string().trim().min(1).max(60), cart: z.record(z.string(), z.unknown()) }), async (c) => {
    const id = uid(), cart = JSON.stringify(c.body.cart);
    if (cart.length > 100_000) throw bad("This bill is too large to hold.");
    await insert("held_bills", { id, branch_id: c.branch(), user_id: c.user.id, label: c.body.label, cart, created_at: now() }).run();
    return { id };
  }),
  route("DELETE", "/held/:id", "pos.sell", async (c) => {
    // Whoever deletes first gets the bill, so two tills cannot resume it together.
    const r = await run("DELETE FROM held_bills WHERE id=? AND branch_id=?", c.params.id, c.branch());
    if (!r.meta.changes) throw conflict("That bill was already resumed.", "GONE");
  }),
];
