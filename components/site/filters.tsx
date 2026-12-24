"use client";
import { SlidersHorizontal } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Button, Field, Select } from "@/components/ui";
import { useShop } from "./cart";
import { Sheet } from "./sheet";

export function Filters({ cats, brands, total }: { cats: { v: string; l: string }[]; brands: string[]; total: number }) {
  const { t } = useShop(), router = useRouter(), sp = useSearchParams(), [open, setOpen] = useState(false), used = ["category", "brand", "sort", "offers"].filter((k) => sp.get(k)).length;
  const set = (k: string, v: string) => { const n = new URLSearchParams(sp.toString()); if (v) n.set(k, v); else n.delete(k); n.delete("page"); router.replace(`/products?${n}`, { scroll: false }); };
  const fields = <><Field label={t.category}>{(id) => <Select id={id} value={sp.get("category") ?? ""} onChange={(e) => set("category", e.target.value)}><option value="">{t.any}</option>{cats.map((c) => <option key={c.v} value={c.v}>{c.l}</option>)}</Select>}</Field>
    <Field label={t.brand}>{(id) => <Select id={id} value={sp.get("brand") ?? ""} onChange={(e) => set("brand", e.target.value)}><option value="">{t.any}</option>{brands.map((b) => <option key={b}>{b}</option>)}</Select>}</Field>
    <Field label={t.sort}>{(id) => <Select id={id} value={sp.get("sort") ?? ""} onChange={(e) => set("sort", e.target.value)}><option value="">{t.newest}</option><option value="popular">{t.popular}</option><option value="name">{t.az}</option><option value="price">{t.low}</option><option value="price-desc">{t.high}</option></Select>}</Field></>;
  return <><div className="hidden gap-4 md:grid md:grid-cols-3">{fields}</div><Button variant="outline" className="w-full md:hidden" onClick={() => setOpen(true)}><SlidersHorizontal className="size-4" />{t.filter}{used > 0 && <span className="num grid size-6 place-items-center rounded-full bg-brand text-xs text-white">{used}</span>}</Button>
    <Sheet open={open} onClose={() => setOpen(false)} side="bottom" title={t.filter} close={t.close} footer={<div className="flex gap-3"><Button variant="outline" size="lg" onClick={() => { router.replace("/products", { scroll: false }); setOpen(false); }}>{t.clear}</Button><Button size="lg" className="flex-1" onClick={() => setOpen(false)}>{t.show} ({total})</Button></div>}><div className="grid gap-4 pb-2">{fields}</div></Sheet></>;
}
