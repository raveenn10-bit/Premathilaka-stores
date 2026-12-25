import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReceiptSettings } from "@/components/app/session";
import { ReceiptView } from "@/components/app/receipt";
import { money } from "@/lib/money";
import { first, setting, type Row } from "@/lib/server/db";
import { receipt } from "@/lib/server/routes/sales";
import { serviceView } from "@/lib/server/routes/services";
export const dynamic = "force-dynamic";
/** The card WhatsApp shows under the link. */
export async function generateMetadata({ params }: { params: Promise<{ token: string }> }): Promise<Metadata> {
  const { token } = await params, [s, b] = await Promise.all([first("SELECT invoice_no,total_cents FROM sales WHERE public_token=?", token), setting<Record<string, string | null>>("business")]);
  const title = s ? `Bill ${s.invoice_no}` : "Receipt", description = s ? `Total ${money(s.total_cents)}. Tap to view, print or download.` : "Tap to view, print or download.";
  return { title, description, robots: { index: false, follow: false }, referrer: "no-referrer", openGraph: { title: `${title}, ${b.name}`, description, images: ["/og.png"] } };
}
/** Only what is printed on the bill goes to the browser. Staff notes, refund reasons and internal IDs stay on the server. */
function publicBill(r: Row): Record<string, unknown> {
  const { id: _i, branch_id: _b, note: _n, customer_id, items, refunds, payments, ...bill } = r;
  return { ...bill, customer_id: customer_id ? "member" : null, items: (items as Row[]).map(({ id: _x, product_id: _p, ...x }, i) => ({ ...x, id: String(i) })), payments: (payments as Row[]).map(({ reference: _c, ...x }) => x), refunds: (refunds as Row[]).map(({ reason: _r, ...x }) => x) };
}
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params, sale = await first("SELECT id FROM sales WHERE public_token=?", token), sv = sale ? null : await first("SELECT id FROM service_transactions WHERE public_token=?", token);
  if (!sale && !sv) notFound();
  let s: Record<string, unknown>;
  if (sale) s = publicBill((await receipt(sale.id)) as Row);
  else { const t = (await serviceView(sv!.id))!; s = Object.fromEntries(["service_no", "public_token", "at", "cashier", "branch_name", "branch_address", "branch_phone", "biller_name", "amount_cents", "service_charge_cents", "method", "provider_ref", "status", "mode"].map((k) => [k, t[k]])); s.account_no = String(t.account_no).replace(/.(?=.{4})/g, "•"); }
  const [business, rs, tax] = await Promise.all([setting<Record<string, string | null>>("business"), setting<ReceiptSettings>("receipt"), setting<{ enabled: boolean; label: string; registration_no: string }>("tax")]);
  return <main className="desk mx-auto max-w-3xl p-4 sm:py-10"><h1 className="mb-1 text-2xl font-bold tracking-tight">{business.name}</h1><p className="mb-5 text-soft">{String(s.invoice_no ?? s.service_no)}</p><ReceiptView s={s} ctx={{ business, receipt: rs, tax }} copy /></main>;
}
