"use client";
import { AlertTriangle } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Page, Panel, type Any } from "@/components/app/kit";
import { Bars } from "@/components/app/chart";
import { useSession } from "@/components/app/session";
import { Badge, Button, Empty, Notice } from "@/components/ui";
import { localDay, useApi, when } from "@/lib/client";
import { money, qtyText } from "@/lib/money";

const delta = (a: number, b: number) => (b > 0 ? `${a >= b ? "+" : ""}${Math.round(((a - b) / b) * 100)}% on yesterday` : "No sales yesterday");
export default function Dashboard() {
  const s = useSession(), router = useRouter(), ok = s.can("reports.view"), { data: d, error } = useApi(ok ? `/dashboard?branch=${s.branch}` : null);
  useEffect(() => { if (!ok) router.replace(s.can("pos.sell") ? "/pos" : "/admin/products"); }, [ok, router, s]);
  if (error) return <Notice tone="bad">{error.message}</Notice>;
  if (!d) return <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-busy="true">{[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="skeleton h-36" />)}</div>;
  const Stat = ({ l, v, n }: { l: string; v: string | number; n?: string }) => <div className="border-b border-line px-5 py-4 sm:border-r"><p className="text-sm text-soft">{l}</p><p className="num text-xl font-bold">{v}</p>{n && <p className="text-sm text-soft">{n}</p>}</div>;
  const m = d.month, days = Array.from({ length: 14 }, (_, i) => localDay(i - 13)), shown = s.branches.filter((b) => s.branch === "all" || b.id === s.branch);
  const L = ({ title, href, items, row, empty }: { title: string; href: string; items: Any[]; row: (r: Any) => [string, string, React.ReactNode]; empty: string }) => <Panel title={title} actions={<Link href={href} className="py-2 text-sm font-semibold text-brand underline underline-offset-4">Open</Link>}>{items.length ? <ul className="px-5 pb-3">{items.slice(0, 6).map((r, i) => { const [a, b, c] = row(r); return <li key={r.id ?? i} className="flex items-center justify-between gap-3 border-b border-line py-2.5 last:border-0"><span className="min-w-0"><b className="block truncate font-semibold">{a}</b><span className="text-sm text-soft">{b}</span></span><span className="num shrink-0 text-right font-semibold">{c}</span></li>; })}</ul> : <p className="px-5 pb-5 text-soft">{empty}</p>}</Panel>;
  return <Page title={new Date(d.date).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })} actions={s.can("pos.sell") && <Button asChild variant="accent"><Link href="/pos">Open the till</Link></Button>}>
    {d.products.unverified > 0 && s.can("products.approve") && <Link href="/admin/products?status=unverified" className="mb-4 flex items-center gap-3 rounded-xl bg-amber-soft px-5 py-3.5 font-semibold text-amber-ink hover:underline"><AlertTriangle className="size-5 shrink-0" />{d.products.unverified} products need a price check and approval before they can be sold</Link>}
    <div className="grid gap-4 lg:grid-cols-[1.1fr_2fr]"><section className="rounded-xl bg-[#1b4332] p-6 text-white"><h2 className="font-semibold text-white/85">Sales today</h2><p className="num mt-1 text-4xl font-bold sm:text-5xl">{money(d.today.net_sales)}</p><p className="mt-1 text-white/85">{d.today.bills} {d.today.bills === 1 ? "bill" : "bills"}. {delta(d.today.net_sales, d.yesterday.net_sales)}</p><dl className="mt-6 grid grid-cols-3 gap-3 border-t border-white/20 pt-4 text-sm">{[["Yesterday", d.yesterday], ["This week", d.week], ["This month", m]].map(([l, v]) => <div key={l}><dt className="text-white/75">{l}</dt><dd className="num font-bold">{money(v.net_sales)}</dd></div>)}</dl></section>
      <Panel title="Net sales, last 14 days"><Bars days={days} series={shown.map((b) => ({ id: b.id, name: b.name, slot: s.branches.findIndex((x) => x.id === b.id), values: days.map((x) => d.trend.filter((t: Any) => t.d === x && t.branch_id === b.id).reduce((a: number, t: Any) => a + t.v, 0)) }))} /></Panel></div>
    <Panel title="This month so far" className="mt-4 overflow-hidden"><div className="mt-2 grid border-t border-line sm:grid-cols-2 lg:grid-cols-4"><Stat l="Cost of goods sold" v={money(m.cogs)} n={m.cogs_incomplete ? `Cost unknown on ${m.cogs_incomplete} bills` : undefined} /><Stat l="Gross profit" v={money(m.gross_profit)} /><Stat l="Expenses" v={money(m.expenses)} /><Stat l="Net profit" v={money(m.net_profit)} n="From recorded costs and expenses" /><Stat l="Bill payments handled" v={money(m.service_volume)} n="Customers' money, not sales" /><Stat l="Commission and charges" v={money(m.service_revenue)} n={m.service_pending ? `${m.service_pending} still pending` : undefined} /><Stat l="Points held by customers" v={d.loyalty.balance.toLocaleString()} n={`${d.loyalty.customers} customers`} /><Stat l="Open drawers" v={d.open_drawers} /></div></Panel>
    <div className="mt-4 grid gap-4 lg:grid-cols-3">
      <L title="Low stock" href="/admin/inventory" items={d.low_stock} empty="Nothing is below its minimum level." row={(r) => [[r.brand, r.name].filter(Boolean).join(" "), r.branch_name, `${qtyText(r.qty_milli)} of ${qtyText(r.min_stock_milli)}`]} />
      <L title="Expiring soon" href="/admin/inventory?tab=expiry" items={d.expiring} empty="No dated stock is close to expiry." row={(r) => [[r.brand, r.name].filter(Boolean).join(" "), `${r.branch_name}, ${qtyText(r.qty_milli)} left`, r.expiry < d.date ? <Badge tone="bad">Expired</Badge> : r.expiry]} />
      <L title="Top sellers this month" href="/admin/reports" items={d.month_detail.top} empty="Sales will appear here after the first bill." row={(r) => [[r.brand, r.name].filter(Boolean).join(" "), `${qtyText(r.qty_milli)} sold`, money(r.net_cents)]} />
      <L title="Payment methods this month" href="/admin/reports" items={d.month_detail.methods} empty="No payments yet." row={(r) => [{ cash: "Cash", card: "Card", bank_transfer: "Bank transfer", credit: "Credit" }[r.method as string] ?? r.method, "", money(r.cents)]} />
      <L title="Owed to suppliers" href="/admin/suppliers" items={d.suppliers} empty="No outstanding balances." row={(r) => [r.name, r.balance_cents < 0 ? "Credit with supplier" : "", money(r.balance_cents)]} />
      <L title="Cash drawer differences" href="/admin/cash" items={d.month_detail.cash.filter((c: Any) => c.closed_at)} empty="No drawers closed this month." row={(r) => [r.user_name, `${r.branch_name}, ${when(r.closed_at)}`, r.diff_cents === 0 ? <Badge tone="good">Exact</Badge> : <span className="text-chili">{money(r.diff_cents)}</span>]} />
    </div>
    {s.branch === "all" && s.branches.length > 1 && !d.month_detail.branches.length && <Empty title="No branch results yet" />}
  </Page>;
}
