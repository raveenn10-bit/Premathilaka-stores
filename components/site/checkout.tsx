"use client";
import Link from "next/link";
import { useState } from "react";
import { Button, Empty, Field, Input, Textarea } from "@/components/ui";
import { cn } from "@/lib/cn";
import { money } from "@/lib/money";
import { Lines, useChecked, useShop } from "./cart";
import { WhatsApp } from "./glyphs";

interface P { shop: string; branches: { id: string; name: string }[]; pickup: boolean; delivery: boolean; deliveryNote: string | null; me: { name: string; no: string; points: number } | null; redeem: boolean }
export function Checkout({ shop, branches, pickup, delivery, deliveryNote, me, redeem }: P) {
  const { items, t, ready, ordering, whatsapp, branch } = useShop(), { r, changed } = useChecked(true), [how, setHow] = useState(pickup || !delivery ? "pickup" : "delivery"), [at, setAt] = useState(branches.some((b) => b.id === branch) ? branch : (branches[0]?.id ?? "")), [name, setName] = useState(me?.name ?? ""), [addr, setAddr] = useState(""), [note, setNote] = useState(""), [pts, setPts] = useState(false);
  if (!ready) return <div className="skeleton h-72" />;
  if (!items.length) return <Empty title={t.cartEmpty} action={<Button asChild><Link href="/products">{t.shop}</Link></Button>}>{t.cartEmptyBody}</Empty>;
  const good = r ? items.filter((i) => { const c = r.items.find((x) => x.id === i.id); return c?.ok && c.in_stock !== 0; }) : [], place = branches.find((b) => b.id === at)?.name;
  const msg = [`${t.orderHead}: ${shop}`, "", ...good.map((i, n) => { const c = r!.items.find((x) => x.id === i.id)!; return `${n + 1}. ${i.name}${i.detail ? ` (${i.detail})` : ""} × ${i.qty}${c.line_cents != null ? ` = ${money(c.line_cents)}` : ` (${t.askPrice})`}`; }), "", r?.total_cents ? `${t.subtotal}: ${money(r.total_cents)}` : "", `${how === "delivery" ? t.delivery : t.pickup}${place ? `: ${place}` : ""}`, how === "delivery" ? `${t.addr}: ${addr.trim()}` : "", name.trim() && `${t.name}: ${name.trim()}`, pts && me ? `${t.usePoints} (${me.no})` : "", note.trim() && `${t.note}: ${note.trim()}`].filter((x, i) => x || i === 1).join("\n");
  const choice = (v: string, l: string) => <label className={cn("flex min-h-13 cursor-pointer items-center gap-3 rounded-lg border-2 px-4 font-semibold", how === v ? "border-brand bg-brand-soft" : "border-line bg-card")}><input type="radio" name="how" value={v} checked={how === v} onChange={() => setHow(v)} className="size-5 accent-[#0b5a33]" />{l}</label>;
  return <form className="grid gap-8 lg:grid-cols-[1.1fr_1fr] lg:gap-14" onSubmit={(e) => { e.preventDefault(); window.open(`https://wa.me/${whatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(msg)}`, "_blank", "noopener"); }}>
    <div className="grid content-start gap-5"><fieldset className="grid gap-3"><legend className="mb-3 text-xl font-bold">{t.getOrder}</legend>{(pickup || !delivery) && choice("pickup", t.pickup)}{delivery && choice("delivery", t.delivery)}{!delivery && <p className="text-soft">{t.noDelivery}</p>}{how === "delivery" && deliveryNote && <p className="text-soft">{deliveryNote}</p>}</fieldset>
      {branches.length > 1 && <Field label={t.branch}>{(id) => <select id={id} className="field" value={at} onChange={(e) => setAt(e.target.value)}>{branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select>}</Field>}
      <Field label={t.name}>{(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" maxLength={80} required />}</Field>{how === "delivery" && <Field label={t.addr}>{(id) => <Textarea id={id} value={addr} onChange={(e) => setAddr(e.target.value)} autoComplete="street-address" maxLength={300} required />}</Field>}<Field label={t.note}>{(id) => <Textarea id={id} value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} />}</Field>
      {redeem && me && me.points > 0 && <label className="flex items-start gap-3"><input type="checkbox" checked={pts} onChange={(e) => setPts(e.target.checked)} className="mt-0.5 size-5 accent-[#0b5a33]" /><span className="font-semibold">{t.usePoints} ({me.points.toLocaleString()})<span className="block font-normal text-soft">{t.pointsAtShop}</span></span></label>}</div>
    <div className="self-start rounded-xl border border-line bg-card p-5 sm:p-7"><h2 className="text-xl font-bold">{t.review}</h2>{changed && <p className="mt-3 rounded-lg bg-amber-soft px-4 py-2.5 text-sm text-amber-ink">{t.changed}</p>}<Lines r={r} /><p className="flex items-baseline justify-between border-t border-line pt-4 font-bold"><span>{t.subtotal}</span><span className="num text-2xl" data-total>{r ? (r.total_cents ? money(r.total_cents) : t.askPrice) : "…"}</span></p><p className="mt-1 text-sm text-soft">{r?.unpriced && r.total_cents > 0 ? `${t.someNoPrice} ` : ""}{t.totalNote}</p>
      {ordering ? <><Button type="submit" size="lg" className="mt-5 w-full" disabled={!good.length}><WhatsApp className="size-5" />{t.send}</Button><p className="mt-3 text-sm text-soft">{t.sendNote}</p></> : <p className="mt-5 font-semibold">{t.noOrder}</p>}</div>
  </form>;
}
