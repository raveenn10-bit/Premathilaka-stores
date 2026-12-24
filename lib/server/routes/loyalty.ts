import { z } from "zod";
import { hashSecret } from "../auth";
import { all, bump, first, insert, insertNumbered, now, setting, stmt, today, tx, uid, update, type Row } from "../db";
import { bad, conflict, notFound } from "../error";
import { can } from "../auth";
import { AppError } from "../error";
import { zBool, route, zCents, zDate, zId, zKey, zOpt } from "../http";
import { cashMove, openSession } from "./sales";

export interface LoyaltyRule {
  approved: boolean; earn_spend_cents: number | null; earn_points: number; redeem_cents_per_point: number | null; min_redeem_points: number; max_redeem_pct: number;
  expiry_days: number | null; birthday_pct: number; earn_on_credit: boolean;
}
export const loyaltyRule = () => setting<LoyaltyRule>("loyalty");

export async function multipliers(cust: Row, rule: LoyaltyRule, day: string) {
  const g = cust.group_id ? await first("SELECT points_pct FROM customer_groups WHERE id=?", cust.group_id) : null;
  const t = await first("SELECT points_pct FROM membership_tiers WHERE min_lifetime_points<=? ORDER BY min_lifetime_points DESC LIMIT 1", cust.lifetime_points);
  const birthday = cust.birthday && cust.birthday.slice(5) === day.slice(5) ? rule.birthday_pct : 100;
  return [g?.points_pct ?? 100, t?.points_pct ?? 100, birthday];
}

/** Debits use the oldest points first, so only points past their date that no debit has covered yet expire. */
export async function expirePoints(customerId: string) {
  const day = today();
  const r = await first(`SELECT COALESCE(SUM(CASE WHEN points>0 AND expires_on IS NOT NULL AND expires_on<? THEN points ELSE 0 END),0) lapsed,
    COALESCE(-SUM(CASE WHEN points<0 THEN points ELSE 0 END),0) used, COALESCE(SUM(points),0) balance, COUNT(*) n FROM loyalty_transactions WHERE customer_id=?`, day, customerId);
  const n = Math.min(r!.lapsed - r!.used, r!.balance);
  if (n <= 0) return 0;
  // Keyed on ledger length: two simultaneous runs produce the same key and only one is kept.
  await stmt("INSERT INTO loyalty_transactions (id,customer_id,at,kind,points,reason,unique_key) VALUES (?,?,?,'expire',?,'Points expired',?) ON CONFLICT (unique_key) DO NOTHING", uid(), customerId, now(), -n, `expire:${customerId}:${r!.n}`).run();
  return n;
}

export const normalMobile = (s: string) => {
  const d = s.replace(/[\s()-]/g, "").replace(/^\+?94/, "0").replace(/^0094/, "0");
  return /^0\d{9}$/.test(d) ? d : null;
};
const zMobile = z.string().transform((s, x) => normalMobile(s) ?? (x.addIssue({ code: "custom", message: "Enter a 10-digit Sri Lankan number" }), z.NEVER));
const zPin = z.string().regex(/^\d{6}$/, "PIN must be 6 digits");

const custSchema = z.object({ mobile: zMobile, name: z.string().trim().min(1).max(100), email: zOpt(120), address: zOpt(), birthday: zDate.nullish(), group_id: zId.nullish(), pin: zPin.nullish(), credit_limit_cents: zCents.optional() });
const custCols = "c.id,c.customer_no,c.mobile,c.name,c.email,c.address,c.birthday,c.group_id,c.points_balance,c.lifetime_points,c.credit_limit_cents,c.credit_balance_cents,c.is_active,c.created_at,c.pin_hash IS NOT NULL has_pin,g.name group_name,(SELECT t.name FROM membership_tiers t WHERE t.min_lifetime_points<=c.lifetime_points ORDER BY t.min_lifetime_points DESC LIMIT 1) tier";

export async function customerView(id: string) {
  await expirePoints(id);
  const c = await first(`SELECT ${custCols} FROM customers c LEFT JOIN customer_groups g ON g.id=c.group_id WHERE c.id=?`, id);
  if (!c) throw notFound("Customer");
  return c;
}

export const loyaltyRoutes = [
  route("GET", "/customers", "customers.manage", async (c) => {
    const q = c.q("q")?.trim() ?? "", m = normalMobile(q) ?? q;
    return all(`SELECT ${custCols} FROM customers c LEFT JOIN customer_groups g ON g.id=c.group_id WHERE ?='' OR c.mobile LIKE ? OR c.name LIKE ? OR c.customer_no LIKE ? ORDER BY c.name LIMIT 200`, q, `%${m}%`, `%${q}%`, `%${q}%`);
  }),
  route("GET", "/customers/:id", "customers.manage", async (c) => {
    const cust = await customerView(c.params.id);
    const [ledger, purchases, credit] = await Promise.all([
      all("SELECT l.*,u.name user_name FROM loyalty_transactions l LEFT JOIN users u ON u.id=l.user_id WHERE l.customer_id=? ORDER BY l.at DESC, l.rowid DESC LIMIT 200", c.params.id),
      all("SELECT s.id,s.invoice_no,s.at,s.total_cents,s.refunded_cents,b.name branch_name FROM sales s JOIN branches b ON b.id=s.branch_id WHERE s.customer_id=? ORDER BY s.at DESC LIMIT 100", c.params.id),
      all("SELECT * FROM customer_ledger WHERE customer_id=? ORDER BY at DESC LIMIT 100", c.params.id),
    ]);
    return { ...cust, ledger, purchases, credit };
  }),
  route("POST", "/customers", "customers.manage", custSchema, async (c) => {
    const { pin, credit_limit_cents, ...r } = c.body;
    if (credit_limit_cents && !can(c.user, "customers.credit")) throw new AppError(403, "FORBIDDEN", "You cannot set credit limits.");
    const id = uid(), branch = c.req.headers.get("x-branch-id");
    await tx([bump("*", "customer"), insertNumbered("customers", "customer_no", "PS", "*", "customer", { id, ...r, pin_hash: pin ? await hashSecret(pin) : null, credit_limit_cents: credit_limit_cents ?? 0, registered_branch: branch && c.user.branches.includes(branch) ? branch : null, created_at: now() }), c.audit("customer.create", "customer", id)]);
    return customerView(id);
  }),
  route("PATCH", "/customers/:id", "customers.manage", custSchema.partial().extend({ is_active: zBool.optional() }), async (c) => {
    const { pin, ...r } = c.body;
    if (r.credit_limit_cents !== undefined && !can(c.user, "customers.credit")) throw new AppError(403, "FORBIDDEN", "You cannot set credit limits.");
    const set: Row = { ...r };
    if (pin) set.pin_hash = await hashSecret(pin);
    if (Object.keys(set).length) await tx([update("customers", c.params.id, set), pin ? stmt("DELETE FROM customer_sessions WHERE customer_id=?", c.params.id) : null, c.audit("customer.update", "customer", c.params.id, { fields: Object.keys(set) })]);
    return customerView(c.params.id);
  }),
  route("POST", "/customers/:id/points", "loyalty.adjust", z.object({ points: z.number().int().min(-10_000_000).max(10_000_000).refine((n) => n !== 0, "Enter points to add or remove").optional(), set_to: z.number().int().min(0).max(10_000_000).optional(), from: z.number().int().optional(), reason: z.string().trim().min(3, "A reason is required").max(300), idempotency_key: zKey }), async (c) => {
    const { reason, set_to, from } = c.body;
    let points = c.body.points;
    if (set_to !== undefined) {
      // A new balance is stored as the difference, so the history still adds up. If points moved since the screen was opened, staff must look again.
      const has = (await customerView(c.params.id)).points_balance as number;
      if (from !== undefined && from !== has) throw conflict(`The balance has changed to ${has} points. Check it and try again.`, "BALANCE_CHANGED");
      points = set_to - has;
      if (!points) throw bad(`The balance is already ${has} points.`);
    }
    if (!points) throw bad("Enter points to add or remove.");
    await tx([insert("loyalty_transactions", { id: uid(), customer_id: c.params.id, branch_id: null, at: now(), kind: "adjust", points, expires_on: null, ref_id: null, reason, user_id: c.user.id, unique_key: `adjust:${c.body.idempotency_key}` }), c.audit("loyalty.adjust", "customer", c.params.id, { points, reason })]);
    return customerView(c.params.id);
  }),
  route("POST", "/customers/:id/credit-payments", "customers.manage", z.object({ amount_cents: zCents.min(1), method: z.enum(["cash", "card", "bank_transfer"]), idempotency_key: zKey }), async (c) => {
    const branch = c.branch(), b = c.body, id = uid();
    const cust = await first("SELECT credit_balance_cents FROM customers WHERE id=?", c.params.id);
    if (!cust) throw notFound("Customer");
    if (b.amount_cents > cust.credit_balance_cents) throw bad("That is more than the customer owes.");
    const s = b.method === "cash" ? await openSession(c.user.id, branch) : null;
    await tx([insert("customer_ledger", { id, customer_id: c.params.id, branch_id: branch, at: now(), business_date: today(), kind: "payment", amount_cents: -b.amount_cents, method: b.method, ref_id: null, idempotency_key: b.idempotency_key, user_id: c.user.id }), s ? cashMove(s, "credit_payment", b.amount_cents, id, c.user.id) : null, c.audit("customer.credit_payment", "customer", c.params.id, { amount_cents: b.amount_cents }, branch)]);
    return customerView(c.params.id);
  }),
  route("GET", "/loyalty/config", "staff", async () => ({ rule: await loyaltyRule(), groups: await all("SELECT * FROM customer_groups ORDER BY name"), tiers: await all("SELECT * FROM membership_tiers ORDER BY min_lifetime_points") })),
  route("PUT", "/loyalty/config", "loyalty.configure", z.object({
    approved: zBool, earn_spend_cents: zCents.min(1).nullable(), earn_points: z.number().int().min(1).max(10000), redeem_cents_per_point: zCents.min(1).nullable(), min_redeem_points: z.number().int().min(0),
    max_redeem_pct: z.number().int().min(1).max(100), expiry_days: z.number().int().min(1).max(3650).nullable(), birthday_pct: z.number().int().min(100).max(1000), earn_on_credit: zBool,
  }), async (c) => {
    if (c.body.approved && (!c.body.earn_spend_cents || !c.body.redeem_cents_per_point)) throw bad("Set both the earning rate and the value of a point before approving.");
    await tx([stmt("UPDATE settings SET value=?,updated_at=?,updated_by=? WHERE key='loyalty'", JSON.stringify(c.body), now(), c.user.id), c.audit("loyalty.configure", "settings", "loyalty", c.body)]);
  }),
  ...(["groups", "tiers"] as const).flatMap((k) => {
    const table = k === "groups" ? "customer_groups" : "membership_tiers";
    const base = z.object({ name: z.string().trim().min(1).max(60), points_pct: z.number().int().min(0).max(1000) });
    const schema = k === "groups" ? base : base.extend({ min_lifetime_points: z.number().int().min(0) });
    return [
      route("POST", `/loyalty/${k}`, "loyalty.configure", schema, async (c) => { const id = uid(); await tx([insert(table, { id, ...c.body }), c.audit("loyalty.configure", k, id, c.body)]); return { id }; }),
      route("PATCH", `/loyalty/${k}/:id`, "loyalty.configure", schema, async (c) => { await tx([update(table, c.params.id, c.body), c.audit("loyalty.configure", k, c.params.id, c.body)]); }),
      route("DELETE", `/loyalty/${k}/:id`, "loyalty.configure", async (c) => {
        if (k === "groups" && (await first("SELECT 1 FROM customers WHERE group_id=?", c.params.id))) throw conflict("Move customers out of this group first.");
        await tx([stmt(`DELETE FROM ${table} WHERE id=?`, c.params.id), c.audit("loyalty.configure", k, c.params.id, "deleted")]);
      }),
    ];
  }),
];
