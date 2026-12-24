import { z } from "zod";
import { randomToken, sha256 } from "../auth";
import { all, bindings, bump, first, insert, insertMany, insertNumbered, leaveState, now, stmt, today, tx, uid, update, type Row } from "../db";
import { AppError, bad, conflict, notFound } from "../error";
import { zBool, marks, route, zCents, zDate, zId, zKey, zOpt, type Ctx } from "../http";
import { paygoState, provider, verifyPaygoSignature } from "../providers/paygo";
import { cashMove, openSession } from "./sales";

const earnings = (t: Row, sign: 1 | -1) => insertMany("service_commissions", [["commission", t.commission_cents], ["service_charge", t.service_charge_cents]].filter(([, v]) => v).map(([kind, v]) => ({
  id: uid(), service_id: t.id, branch_id: t.branch_id, business_date: today(), kind: sign < 0 ? "reversal" : kind, amount_cents: sign * (v as number), at: now() })));

export const serviceView = (id: string) => first(`SELECT t.*,b.name biller_name,b.category,br.name branch_name,br.code branch_code,br.address branch_address,br.phone branch_phone,u.name cashier FROM service_transactions t JOIN billers b ON b.id=t.biller_id JOIN branches br ON br.id=t.branch_id JOIN users u ON u.id=t.user_id WHERE t.id=?`, id);
async function owned(c: Ctx) {
  const t = await serviceView(c.params.id);
  if (!t || !c.user.branches.includes(t.branch_id)) throw notFound("Transaction");
  return t;
}

export const serviceRoutes = [
  route("GET", "/billers", "staff", () => all("SELECT * FROM billers ORDER BY category,name")),
  ...["POST", "PATCH"].map((m) => route(m, m === "POST" ? "/billers" : "/billers/:id", "settings.manage", z.object({ name: z.string().trim().min(1).max(80), category: z.enum(["reload", "electricity", "water", "telecom", "television", "other"]), commission_bp: z.number().int().min(0).max(10000).nullish(), service_charge_cents: zCents.default(0), provider_code: zOpt(60), is_active: zBool.default(true), show_on_web: zBool.default(false) }), async (c) => {
    const id = m === "POST" ? uid() : c.params.id, r = { ...c.body, commission_bp: c.body.commission_bp ?? null };
    await tx([m === "POST" ? insert("billers", { id, ...r }) : update("billers", id, r), c.audit("biller.save", "biller", id, r)]);
    return { id };
  })),
  route("GET", "/services/provider", "services.record|services.reconcile|settings.manage", async () => paygoState()),
  route("GET", "/services/provider/balance", "services.reconcile", () => provider().balance()),
  route("GET", "/services/provider/billers", "settings.manage", () => provider().listBillers()),
  route("POST", "/services/provider/validate", "services.record", z.object({ biller_id: zId, account_no: z.string().trim().min(3).max(40) }), async (c) => {
    const b = await first("SELECT provider_code FROM billers WHERE id=?", c.body.biller_id);
    if (!b?.provider_code) throw bad("This biller is not linked to Pay&Go.");
    return provider().validateAccount(b.provider_code, c.body.account_no);
  }),
  route("GET", "/services", "services.record|services.reconcile", async (c) => {
    const br = c.branches(), d = zDate.catch(today()), from = d.parse(c.q("from") ?? today()), to = d.parse(c.q("to") ?? today()), st = c.q("status") ?? "";
    // Pending items stay listed whatever the date range, so none is forgotten.
    return all(`SELECT t.*,b.name biller_name,b.category,br.name branch_name,u.name cashier FROM service_transactions t JOIN billers b ON b.id=t.biller_id JOIN branches br ON br.id=t.branch_id JOIN users u ON u.id=t.user_id
      WHERE t.branch_id IN (${marks(br.length)}) AND (t.business_date BETWEEN ? AND ? OR t.status='pending') AND (?='' OR t.status=?) ORDER BY t.at DESC LIMIT 1000`, ...br, from, to, st, st);
  }),
  route("GET", "/services/:id", "services.record|services.reconcile", owned),
  route("POST", "/services", "services.record", z.object({
    idempotency_key: zKey, mode: z.enum(["manual", "api"]).default("manual"), biller_id: zId, account_no: z.string().trim().min(3, "Enter the account or mobile number").max(40).regex(/^[A-Za-z0-9 /+-]+$/, "Use letters and numbers only"),
    amount_cents: zCents.min(100), service_charge_cents: zCents.default(0), commission_cents: zCents.nullish(), method: z.enum(["cash", "card", "bank_transfer"]), provider_ref: zOpt(80), status: z.enum(["completed", "pending"]).default("completed"), note: zOpt(), confirm_duplicate: zBool.default(false),
  }), async (c) => {
    const b = c.body, branch = c.branch();
    const prior = await first("SELECT id,biller_id,account_no,amount_cents FROM service_transactions WHERE idempotency_key=?", b.idempotency_key);
    if (prior) { if (prior.biller_id !== b.biller_id || prior.account_no !== b.account_no || prior.amount_cents !== b.amount_cents) throw conflict("This payment key was already used.", "IDEMPOTENCY_MISMATCH"); return { ...(await serviceView(prior.id)), replayed: true }; }
    const biller = await first("SELECT * FROM billers WHERE id=? AND is_active=1", b.biller_id);
    if (!biller) throw notFound("Biller");
    if (b.service_charge_cents !== 0 && b.service_charge_cents !== biller.service_charge_cents) throw bad("The service charge must match the authorised charge for this biller.");
    if (b.mode === "manual" && b.status === "completed" && !b.provider_ref) throw bad("Enter the provider's transaction reference, or save it as pending.", "REFERENCE_REQUIRED");
    if (!b.confirm_duplicate) {
      const d = await first("SELECT service_no,at FROM service_transactions WHERE biller_id=? AND account_no=? AND amount_cents=? AND status IN ('pending','completed') AND at>? ORDER BY at DESC", b.biller_id, b.account_no, b.amount_cents, new Date(Date.now() - 30 * 6e4).toISOString());
      if (d) throw conflict(`The same payment was recorded as ${d.service_no} less than 30 minutes ago.`, "POSSIBLE_DUPLICATE", d);
    }
    const live = b.mode === "api" ? paygoState() : null;
    const prov = b.mode === "api" ? provider() : null; // throws until Pay&Go is fully configured
    if (prov && !biller.provider_code) throw bad("This biller is not linked to Pay&Go.");
    const session = await openSession(c.user.id, branch), id = uid(), at = now();
    const commission = b.commission_cents ?? (biller.commission_bp == null ? 0 : Math.floor((b.amount_cents * biller.commission_bp) / 10000));
    const br = await first("SELECT invoice_prefix FROM branches WHERE id=?", branch);
    const status = prov ? "pending" : b.status;
    const t = { id, public_token: randomToken(18), branch_id: branch, user_id: c.user.id, session_id: session, biller_id: b.biller_id, mode: prov ? live!.mode : "manual", provider: prov ? "paygo" : "external", account_no: b.account_no, amount_cents: b.amount_cents, service_charge_cents: b.service_charge_cents, commission_cents: commission, method: b.method, provider_ref: prov ? null : b.provider_ref, status, at, business_date: today(), note: b.note, idempotency_key: b.idempotency_key };
    await tx([bump(branch, "service"), insertNumbered("service_transactions", "service_no", `${br!.invoice_prefix}S`, branch, "service", t), status === "completed" ? earnings(t, 1) : null,
      b.method === "cash" ? cashMove(session, "service", b.amount_cents + b.service_charge_cents, id, c.user.id) : null, c.audit("service.record", "service", id, { mode: t.mode, status, amount_cents: b.amount_cents }, branch)]);
    if (prov) {
      // Saved as pending before the request leaves, so an unanswered call can always be recovered by status check.
      const r = await prov.pay({ billerCode: biller.provider_code, account: b.account_no, amountCents: b.amount_cents, idempotencyKey: b.idempotency_key });
      await stmt("UPDATE service_transactions SET provider_ref=? WHERE id=? AND provider_ref IS NULL", r.providerRef, id).run();
      if (r.status === "completed") await tx([leaveState("service", id, "pending", "completed", c.user.id), update("service_transactions", id, { status: "completed" }), earnings(t, 1)]);
    }
    return serviceView(id);
  }),
  route("POST", "/services/:id/check", "services.record", async (c) => {
    const t = await owned(c);
    if (t.mode === "manual" || !t.provider_ref) throw bad("Check this payment on the provider's own system.");
    const r = await provider().status(t.provider_ref);
    if (r.status === "completed" && t.status === "pending") await tx([leaveState("service", t.id, "pending", "completed", c.user.id), update("service_transactions", t.id, { status: "completed" }), earnings(t, 1)]);
    return { provider_status: r.status };
  }),
  route("POST", "/services/:id/resolve", "services.reconcile", z.object({ status: z.enum(["completed", "failed", "reversed"]), provider_ref: zOpt(80), note: z.string().trim().min(3, "Add a note").max(300) }), async (c) => {
    const t = await owned(c), b = c.body;
    const okFrom = b.status === "reversed" ? "completed" : "pending";
    if (t.status !== okFrom) throw conflict(`This payment is ${t.status}.`, "STATE_CHANGED");
    if (b.status === "completed" && !(b.provider_ref || t.provider_ref)) throw bad("Enter the provider's transaction reference.", "REFERENCE_REQUIRED");
    // Failed or reversed: the customer gets the money back from the drawer of whoever resolves it.
    const back = b.status !== "completed" && t.method === "cash" ? await openSession(c.user.id, t.branch_id) : null;
    await tx([leaveState("service", t.id, t.status, b.status, c.user.id), update("service_transactions", t.id, { status: b.status, provider_ref: b.provider_ref ?? t.provider_ref, note: b.note }),
      b.status === "completed" ? earnings(t, 1) : b.status === "reversed" ? earnings(t, -1) : null,
      back ? cashMove(back, "service_reversal", -(t.amount_cents + t.service_charge_cents), t.id, c.user.id, b.note) : null, c.audit(`service.${b.status}`, "service", t.id, { note: b.note }, t.branch_id)]);
    return serviceView(t.id);
  }),
  route("POST", "/services/reconcile", "services.reconcile", z.object({ ids: z.array(zId).min(1).max(500) }), async (c) => {
    const br = c.user.branches;
    const r = await stmt(`UPDATE service_transactions SET reconciled_at=?,reconciled_by=? WHERE reconciled_at IS NULL AND status<>'pending' AND branch_id IN (${marks(br.length)}) AND id IN (SELECT value FROM json_each(?))`, now(), c.user.id, ...br, JSON.stringify(c.body.ids)).run();
    await c.audit("service.reconcile", "service", undefined, { count: r.meta.changes }).run();
    return { count: r.meta.changes };
  }),
  route("POST", "/webhooks/paygo", "public", async (c) => {
    const secret = bindings().PAYGO_WEBHOOK_SECRET;
    if (!secret) throw new AppError(503, "PROVIDER_OFF", "Not configured.");
    const raw = await c.req.text();
    if (raw.length > 100_000 || !(await verifyPaygoSignature(raw, c.req.headers.get("x-paygo-signature"), secret))) throw new AppError(401, "BAD_SIGNATURE", "Signature rejected.");
    // Stored once by content hash. Events do not change a payment by themselves: the payload format is not public, so staff confirm by status check.
    await stmt("INSERT INTO webhook_events (id,provider,received_at,payload) VALUES (?,'paygo',?,?) ON CONFLICT (id) DO NOTHING", await sha256(raw), now(), raw).run();
    return { received: true };
  }),
];
