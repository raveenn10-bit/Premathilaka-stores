import type { Metadata } from "next";
import { notFound } from "next/navigation";
import type { ReceiptSettings } from "@/components/app/session";
import { ReceiptView } from "@/components/app/receipt";
import { first, setting } from "@/lib/server/db";
import { receipt } from "@/lib/server/routes/sales";
import { serviceView } from "@/lib/server/routes/services";
export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Receipt", robots: { index: false, follow: false }, referrer: "no-referrer" };
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params, sale = await first("SELECT id FROM sales WHERE public_token=?", token), sv = sale ? null : await first("SELECT id FROM service_transactions WHERE public_token=?", token);
  if (!sale && !sv) notFound();
  let s: Record<string, unknown>;
  if (sale) s = (await receipt(sale.id)) as Record<string, unknown>;
  else { const t = (await serviceView(sv!.id))!; s = Object.fromEntries(["service_no", "public_token", "at", "cashier", "branch_name", "branch_address", "branch_phone", "biller_name", "amount_cents", "service_charge_cents", "method", "provider_ref", "status", "mode"].map((k) => [k, t[k]])); s.account_no = String(t.account_no).replace(/.(?=.{4})/g, "•"); }
  const [business, rs, tax] = await Promise.all([setting<Record<string, string | null>>("business"), setting<ReceiptSettings>("receipt"), setting<{ enabled: boolean; label: string; registration_no: string }>("tax")]);
  return <main className="mx-auto max-w-3xl p-4 sm:py-10"><ReceiptView s={s} ctx={{ business, receipt: rs, tax }} copy /></main>;
}
