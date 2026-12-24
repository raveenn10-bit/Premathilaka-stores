"use client";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { act, api, DataTable, DateRange, Page, Panel, useApproval, useKey, type Any } from "@/components/app/kit";
import { ReceiptView } from "@/components/app/receipt";
import { useSession } from "@/components/app/session";
import { Badge, Button, Empty, Field, Input, Modal, Notice, Select } from "@/components/ui";
import { localDay, useApi, when, type ApiError } from "@/lib/client";
import { amount, money, parseMilli, qtyText } from "@/lib/money";

export default function Sales() {
  const s = useSession(), [r, setR] = useState([localDay(), localDay()]), sp = useSearchParams(), [q, setQ] = useState(sp.get("q") ?? ""), [find, setFind] = useState(sp.get("q") ?? ""), { data, loading, error, reload } = useApi<Any[]>(`/sales?branch=${s.branch}&from=${r[0]}&to=${r[1]}&q=${encodeURIComponent(find)}`), [open, setOpen] = useState<string | null>(null);
  return <Page title="Sales & returns" intro="Find a bill to reprint it or take items back."><div className="mb-4 grid gap-3"><form className="flex max-w-md gap-2" onSubmit={(e) => { e.preventDefault(); setFind(q.trim()); }}><Input type="search" aria-label="Invoice number" placeholder="Invoice number, any date" value={q} onChange={(e) => { setQ(e.target.value); if (!e.target.value) setFind(""); }} /><Button type="submit" variant="outline">Find</Button></form>{!find && <DateRange from={r[0]} to={r[1]} onChange={(a, b) => setR([a, b])} />}</div>
    <DataTable rows={data} loading={loading} error={error} name="Sales" onRow={(x) => setOpen(x.id)} empty={<Empty title={find ? "No invoice with that number" : "No sales in these dates"} />} cols={[{ key: "invoice_no", label: "Invoice" }, { key: "at", label: "Time", render: (x) => <span className="num whitespace-nowrap">{when(x.at)}</span>, value: (x) => when(x.at) }, { key: "branch_name", label: "Branch", hide: s.branch !== "all" }, { key: "customer_name", label: "Customer" }, { key: "cashier", label: "Cashier" }, { key: "methods", label: "Paid by", render: (x) => x.methods?.replace(/_/g, " ").replace(/,/g, ", ") ?? "Points" }, { key: "refunded_cents", label: "Returned", right: true, render: (x) => (x.refunded_cents ? <Badge tone="bad">{amount(x.refunded_cents)}</Badge> : "—"), value: (x) => x.refunded_cents / 100 }, { key: "total_cents", label: "Total", right: true, render: (x) => <b>{amount(x.total_cents)}</b>, value: (x) => x.total_cents / 100 }]} />
    {open && <Sale id={open} onClose={() => { setOpen(null); void reload(); }} />}</Page>;
}
function Sale({ id, onClose }: { id: string; onClose: () => void }) {
  const s = useSession(), { data, reload } = useApi(`/sales/${id}`), [back, setBack] = useState(false);
  if (!data) return <Modal open onClose={onClose} title="Invoice"><div className="skeleton h-72" /></Modal>;
  const left = data.items.some((i: Any) => i.returned_milli < i.qty_milli);
  if (back) return <Return sale={data} onClose={() => setBack(false)} onDone={() => { setBack(false); void reload(); }} />;
  return <Modal open onClose={onClose} title={data.invoice_no} description={`${data.branch_name}, ${when(data.at)}`} footer={left && <Button variant="danger" onClick={() => setBack(true)}>Return items</Button>}>
    {data.refunds.map((f: Any) => <div key={f.refund_no} className="mb-3"><Notice>{f.refund_no}: returned {money(f.value_cents)}{f.money_cents > 0 && `, ${money(f.money_cents)} by ${f.method.replace("_", " ")}`}{f.credit_cents > 0 && `, ${money(f.credit_cents)} off credit`}{f.points_restored > 0 && `, ${f.points_restored} points given back`}. {f.reason}</Notice></div>)}<ReceiptView s={data} ctx={s} copy staff phone={data.customer_mobile ?? ""} /></Modal>;
}
function Return({ sale, onClose, onDone }: { sale: Any; onClose: () => void; onDone: () => void }) {
  const key = useKey(), [v, setV] = useState<Record<string, { q: string; ok: boolean }>>({}), [method, setMethod] = useState("cash"), [reason, setReason] = useState(""), [err, setErr] = useState(""), [busy, setBusy] = useState(false), { withApproval, dialog } = useApproval();
  const go = async () => {
    const items = Object.entries(v).filter(([, x]) => x.q.trim()).map(([k, x]) => ({ sale_item_id: k, qty_milli: parseMilli(x.q), restock: x.ok }));
    if (!items.length || items.some((i) => !i.qty_milli)) return setErr("Enter how many are coming back."); if (reason.trim().length < 3) return setErr("Give a reason for the return.");
    setBusy(true); setErr("");
    try { const r = await withApproval((approval) => api(`/sales/${sale.id}/refunds`, { body: { idempotency_key: key, items, method, reason, approval } })), f = r.refunds.at(-1); await act(Promise.resolve(), f.money_cents ? `Give the customer ${money(f.money_cents)} (${f.method.replace("_", " ")})` : "Return saved. No money to pay out."); onDone(); } catch (e) { setErr((e as ApiError).message); setBusy(false); }
  };
  return <><Modal open onClose={onClose} title={`Return from ${sale.invoice_no}`} footer={<><Button variant="ghost" onClick={onClose}>Back</Button><Button variant="danger" busy={busy} onClick={go}>Save return</Button></>}><div className="grid gap-4">{err && <Notice tone="bad">{err}</Notice>}
    {sale.items.map((i: Any) => { const n = i.qty_milli - i.returned_milli, x = v[i.id] ?? { q: "", ok: true }; return n > 0 && <Panel key={i.id} className="p-4"><p className="font-semibold">{i.name} {i.pack_label}</p><p className="num text-sm text-soft">{qtyText(n)} can come back, paid {amount(i.net_cents)} for {qtyText(i.qty_milli)}</p><div className="mt-2 flex flex-wrap items-center gap-3"><Input aria-label={`Return quantity for ${i.name}`} className="w-28" inputMode="decimal" placeholder="0" value={x.q} onChange={(e) => setV({ ...v, [i.id]: { ...x, q: e.target.value } })} /><Button variant="outline" onClick={() => setV({ ...v, [i.id]: { ...x, q: String(n / 1000) } })}>All</Button><label className="flex min-h-11 items-center gap-2"><input type="checkbox" className="size-5 accent-[var(--brand)]" checked={x.ok} onChange={(e) => setV({ ...v, [i.id]: { ...x, ok: e.target.checked } })} />Put back on the shelf</label></div></Panel>; })}
    <Field label="Refund by" hint="Money owed on credit is reduced first. Points are corrected automatically.">{(id) => <Select id={id} value={method} onChange={(e) => setMethod(e.target.value)}><option value="cash">Cash</option><option value="card">Card</option><option value="bank_transfer">Bank transfer</option></Select>}</Field><Field label="Reason">{(id) => <Input id={id} value={reason} onChange={(e) => setReason(e.target.value)} />}</Field></div></Modal>{dialog}</>;
}
