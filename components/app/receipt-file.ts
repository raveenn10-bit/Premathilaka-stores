import { amount, money, qtyText } from "@/lib/money";
import type { Any } from "./kit";
import type { ReceiptCtx } from "./receipt";

type X = (k: never) => string;
const day = (s: Any) => new Date(s.at).toLocaleDateString("en-GB", { timeZone: "Asia/Colombo" }), time = (s: Any) => new Date(s.at).toLocaleTimeString("en-GB", { timeZone: "Asia/Colombo", hour: "2-digit", minute: "2-digit" });
const local = (p: string | null | undefined) => String(p ?? "").replace(/^\+94(\d{2})(\d{3})(\d{4})$/, "0$1 $2 $3");
const names = (i: Any, ctx: ReceiptCtx) => `${ctx.receipt.language !== "en" && i.name_si ? i.name_si : i.name}${i.pack_label ? ` ${i.pack_label}` : ""}`;
const shop = (ctx: ReceiptCtx) => (ctx.receipt.language !== "en" && ctx.business.name_si ? ctx.business.name_si : ctx.business.name) ?? "";
const foot = (ctx: ReceiptCtx) => { const r = ctx.receipt; return r.language === "en" ? r.footer : r.language === "si" ? r.footer_si : `${r.footer_si}\n${r.footer}`; };
export const fileName = (s: Any) => `Bill-${String(s.invoice_no ?? s.service_no).replace(/[^\w-]/g, "-")}.pdf`;
/** 0771234567, +94 77 123 4567 and 94771234567 all become 94771234567. Anything else is refused. */
export const waNumber = (p: string) => { const d = p.replace(/\D/g, "").replace(/^0094/, "94"), n = /^0\d{9}$/.test(d) ? `94${d.slice(1)}` : /^\d{9}$/.test(d) ? `94${d}` : d; return /^94\d{9}$/.test(n) ? n : null; };

/** The whole bill as a WhatsApp message. Stars make WhatsApp print bold. */
export function billText(s: Any, ctx: ReceiptCtx, xx: X, saved: number, url: string) {
  const x = xx as unknown as (k: string) => string, r = ctx.receipt, line = "━━━━━━━━━━━━━━━", out: string[] = [`*${shop(ctx)}*`];
  if (s.branch_name !== ctx.business.name) out.push(s.branch_name);
  out.push(s.branch_address || ctx.business.address || "", `${x("tel")} ${local(s.branch_phone || ctx.business.phone)}`, line, `${x("bill_no")}: *${s.invoice_no ?? s.service_no}*`, `${x("date")}: ${day(s)} ${time(s)}`, `${x("cashier")}: ${s.cashier}`);
  if (s.customer_name) out.push(`${x("customer")}: ${s.customer_name}`);
  out.push(line);
  if (s.service_no) { out.push(`*${s.biller_name}*`, `${x("account")}: ${s.account_no}`); if (s.provider_ref) out.push(`${x("reference")}: ${s.provider_ref}`); out.push(`${x("amount")}: ${amount(s.amount_cents)}`); if (s.service_charge_cents) out.push(`${x("charge")}: ${amount(s.service_charge_cents)}`); out.push(`*${x("total")}: ${money(s.amount_cents + s.service_charge_cents)}*`, `${x(s.method)}: ${amount(s.amount_cents + s.service_charge_cents)}`); if (s.status !== "completed") out.push(`*${s.status === "pending" ? x("pending") : String(s.status).toUpperCase()}*`); } else {
    s.items.slice(0, 40).forEach((i: Any, n: number) => { out.push(`${n + 1}. ${names(i, ctx)}`, `    ${qtyText(i.qty_milli)} × ${amount(i.unit_price_cents)} = *${amount(i.gross_cents)}*`); if (r.show_discounts && i.discount_cents) out.push(`    ${x("discount")}: -${amount(i.discount_cents)}`); });
    if (s.items.length > 40) out.push(`+${s.items.length - 40}`);
    out.push(line);
    if (r.show_discounts && s.bill_discount_cents) out.push(`${x("subtotal")}: ${amount(s.gross_cents - s.line_discount_cents)}`, `${x("discount")}: -${amount(s.bill_discount_cents)}`);
    out.push(`*${x("total")}: ${money(s.total_cents)}*`);
    if (s.tax_cents) out.push(`${s.tax_label} (${x("incl")}): ${amount(s.tax_cents)}`);
    if (s.points_redeemed) out.push(`${x("used")}: -${amount(s.points_value_cents)}`);
    if (r.show_payments) { for (const p of s.payments) out.push(`${x(p.method)}: ${amount(p.method === "cash" && s.cash_received_cents ? s.cash_received_cents : p.amount_cents)}`); if (s.payments.some((p: Any) => p.method === "cash")) out.push(`${x("change")}: ${amount(s.change_cents)}`); }
    if (s.refunded_cents) out.push(`${x("returned")}: -${amount(s.refunded_cents)}`);
    if (saved) out.push(`${x("saved")}: *${amount(saved)}*`);
    if (r.show_loyalty && s.customer_id && s.points_before != null) out.push(`${x("points")}: ${s.points_before + s.points_earned - s.points_redeemed}`);
  }
  out.push(line, r.language === "en" ? "View or download this bill:" : r.language === "si" ? "බිල බලන්න, බාගන්න:" : "බිල බාගන්න / Download this bill:", url, "", foot(ctx) ?? "");
  return out.join("\n").trim();
}

/** Draws the bill at print sharpness. The browser shapes the Sinhala, so letters join correctly on every phone. */
async function draw(s: Any, ctx: ReceiptCtx, xx: X, saved: number, sans: string) {
  const x = xx as unknown as (k: string) => string, r = ctx.receipt, W = 960, P = 56, R = W - P, cv = document.createElement("canvas"), g = cv.getContext("2d")!, ops: (() => void)[] = []; let y = P;
  const title = `"Abhaya Libre", ${sans}`, font = (px: number, w = 500, f = sans) => `${w} ${px}px ${f}`, probe = `${shop(ctx)}${x("total")}Aa ක`;
  await Promise.all([font(30), font(30, 700), font(30, 800, title)].map((f) => document.fonts.load(f, probe).catch(() => [])));
  const wrap = (t: string, f: string, max: number) => { g.font = f; const out: string[] = []; for (const para of t.split("\n")) { let l = ""; for (const w of para.split(" ")) { const n = l ? `${l} ${w}` : w; if (l && g.measureText(n).width > max) { out.push(l); l = w; } else l = n; } out.push(l); } return out; };
  const text = (t: string, px: number, o: { w?: number; at?: "left" | "center" | "right"; x?: number; f?: string; max?: number; gap?: number } = {}) => { const f = font(px, o.w ?? 500, o.f ?? sans), at = o.at ?? "left", X0 = o.x ?? (at === "center" ? W / 2 : at === "right" ? R : P), h = Math.round(px * (o.gap ?? 1.42)); for (const l of wrap(t, f, o.max ?? R - P)) { const Y = y + h * 0.74; ops.push(() => { g.font = f; g.textAlign = at; g.fillText(l, X0, Y); }); y += h; } };
  const rule = (w = 2, c = "#111", gap = 12) => { y += gap; const Y = y; ops.push(() => { g.fillStyle = c; g.fillRect(P, Y, R - P, w); g.fillStyle = "#111"; }); y += w + gap; };
  const row = (a: string, b: string, px = 29, w = 500) => { const y0 = y; g.font = font(px, w); const bw = g.measureText(b).width; text(b, px, { at: "right", w, max: 9999 }); const y1 = y; y = y0; text(a, px, { w, max: R - P - bw - 24 }); y = Math.max(y, y1); };
  const logo = r.show_logo ? await new Promise<HTMLImageElement | null>((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = ctx.business.logo_key ? `/media/${ctx.business.logo_key}` : "/images/logo-mark.webp"; }) : null;
  if (logo) { const h = 170, w = (logo.width / logo.height) * h, Y = y; ops.push(() => g.drawImage(logo, (W - w) / 2, Y, w, h)); y += h + 10; }
  text(shop(ctx), 62, { w: 800, at: "center", f: title, gap: 1.35 }); if (r.tagline) text(r.tagline, 32, { w: 700, at: "center" }); if (s.branch_name !== ctx.business.name) text(s.branch_name, 32, { w: 700, at: "center" });
  text(s.branch_address || ctx.business.address || "", 28, { at: "center" }); const ph = local(s.branch_phone || ctx.business.phone); if (ph) text(`${x("tel")} ${ph}`, 28, { at: "center" }); if (ctx.tax.enabled && ctx.tax.registration_no) text(`${ctx.tax.label} ${ctx.tax.registration_no}`, 28, { at: "center" });
  rule(); row(x("bill_no"), s.invoice_no ?? s.service_no, 31, 700); row(x("date"), `${day(s)} ${time(s)}`); row(x("cashier"), s.cashier); if (s.customer_name) row(x("customer"), s.customer_name); rule();
  if (s.service_no) { text(s.biller_name, 38, { w: 700 }); row(x("account"), s.account_no); if (s.provider_ref) row(x("reference"), s.provider_ref); row(x("amount"), amount(s.amount_cents)); if (s.service_charge_cents) row(x("charge"), amount(s.service_charge_cents)); rule(); row(x("total"), money(s.amount_cents + s.service_charge_cents), 46, 800); row(x(s.method), amount(s.amount_cents + s.service_charge_cents)); if (s.status !== "completed") text(s.status === "pending" ? x("pending") : String(s.status).toUpperCase(), 32, { w: 700, at: "center" }); } else {
    s.items.forEach((i: Any, n: number) => { const label = Math.max(i.mrp_cents ?? 0, i.list_price_cents); text(`${n + 1}. ${names(i, ctx)}`, 30, { w: 700 }); const y0 = y; text(`${qtyText(i.qty_milli)} × ${amount(i.unit_price_cents)}`, 28, { x: P + 40 }); if (label > i.unit_price_cents) { const y1 = y; y = y0; text(`${x("retail")} ${amount(label)}`, 25, { x: W / 2, at: "center" }); y = y1; } const y2 = y; y = y0; text(amount(i.gross_cents), 30, { at: "right", w: 700 }); y = Math.max(y, y2); if (r.show_discounts && i.discount_cents) row(`     ${x("discount")}`, `-${amount(i.discount_cents)}`, 27); rule(1, "#bbb", 7); });
    y += 6; if (r.show_discounts && s.bill_discount_cents) { row(x("subtotal"), amount(s.gross_cents - s.line_discount_cents)); row(x("discount"), `-${amount(s.bill_discount_cents)}`); }
    row(x("total"), money(s.total_cents), 48, 800); rule(3); if (s.tax_cents) row(`${s.tax_label} (${x("incl")})`, amount(s.tax_cents)); if (s.points_redeemed) row(x("used"), `-${amount(s.points_value_cents)}`);
    if (r.show_payments) { for (const p of s.payments) row(x(p.method), amount(p.method === "cash" && s.cash_received_cents ? s.cash_received_cents : p.amount_cents), 32, 600); if (s.payments.some((p: Any) => p.method === "cash")) row(x("change"), amount(s.change_cents), 32, 600); }
    if (s.refunded_cents) row(x("returned"), `-${amount(s.refunded_cents)}`, 32, 700);
    row(x("count"), String(s.items.length));
    if (saved) { y += 18; const y0 = y; y += 12; text(x("saved"), 32, { w: 700, at: "center" }); text(amount(saved), 56, { w: 800, at: "center", gap: 1.25 }); y += 10; const h = y - y0; ops.push(() => { g.lineWidth = 4; g.strokeRect(P, y0, R - P, h); }); y += 12; }
    if (r.show_loyalty && s.customer_id && s.points_before != null) { rule(); row(x("before"), String(s.points_before)); row(x("earned"), String(s.points_earned)); if (s.points_redeemed) row(x("used"), String(s.points_redeemed)); row(x("points"), String(s.points_before + s.points_earned - s.points_redeemed), 32, 700); } }
  rule(); text(foot(ctx) ?? "", 33, { w: 700, at: "center" }); y += 6; text("Harsh Apex Digital Solutions | harshapex.com.lk", 22, { at: "center" }); y += P - 10;
  cv.width = W; cv.height = Math.ceil(y); g.fillStyle = "#fff"; g.fillRect(0, 0, W, cv.height); g.fillStyle = "#111"; g.strokeStyle = "#111"; for (const o of ops) o();
  return cv;
}
/** A one-page PDF as wide as an 80 mm roll, holding the drawn bill. */
export async function billPdf(s: Any, ctx: ReceiptCtx, x: X, saved: number, sans: string) {
  const cv = await draw(s, ctx, x, saved, sans), blob = await new Promise<Blob>((ok, no) => cv.toBlob((b) => (b ? ok(b) : no(new Error("The bill could not be drawn."))), "image/jpeg", 0.93)), jpg = new Uint8Array(await blob.arrayBuffer());
  const w = 226.77, h = +((w * cv.height) / cv.width).toFixed(2), enc = new TextEncoder(), parts: Uint8Array[] = [], at: number[] = []; let n = 0; const put = (b: Uint8Array | string) => { const u = typeof b === "string" ? enc.encode(b) : b; parts.push(u); n += u.length; }, obj = (i: number, b: string) => { at[i] = n; put(`${i} 0 obj\n${b}\nendobj\n`); };
  const page = `q ${w} 0 0 ${h} 0 0 cm /I Do Q`; put("%PDF-1.4\n"); obj(1, "<</Type/Catalog/Pages 2 0 R>>"); obj(2, "<</Type/Pages/Kids[3 0 R]/Count 1>>"); obj(3, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${w} ${h}]/Resources<</XObject<</I 4 0 R>>>>/Contents 5 0 R>>`);
  at[4] = n; put(`4 0 obj\n<</Type/XObject/Subtype/Image/Width ${cv.width}/Height ${cv.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${jpg.length}>>\nstream\n`); put(jpg); put("\nendstream\nendobj\n"); obj(5, `<</Length ${page.length}>>\nstream\n${page}\nendstream`);
  const xref = n; put(`xref\n0 6\n0000000000 65535 f \n${[1, 2, 3, 4, 5].map((i) => `${String(at[i]).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<</Size 6/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`);
  return new File(parts as BlobPart[], fileName(s), { type: "application/pdf" });
}
