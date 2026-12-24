"use client";
import { Search } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Field, Input, Select } from "@/components/ui";
import type { Text } from "@/lib/site-text";

export function Filters({ t, cats, brands }: { t: Text; cats: { v: string; l: string }[]; brands: string[] }) {
  const router = useRouter(), sp = useSearchParams(), [q, setQ] = useState(sp.get("q") ?? ""), first = useRef(true);
  const set = (k: string, v: string) => { const n = new URLSearchParams(sp.toString()); if (v) n.set(k, v); else n.delete(k); n.delete("page"); router.replace(`/products?${n}`, { scroll: false }); };
  useEffect(() => { if (first.current) { first.current = false; return; } const x = setTimeout(() => set("q", q.trim()), 350); return () => clearTimeout(x); /* oxlint-disable-next-line react/exhaustive-deps */ }, [q]);
  return <form role="search" onSubmit={(e) => { e.preventDefault(); set("q", q.trim()); }} className="grid grid-cols-2 gap-3 lg:grid-cols-[2fr_1fr_1fr_1fr]">
    <Field label={t.search} className="col-span-2 lg:col-span-1">{(id) => <div className="relative"><Search className="pointer-events-none absolute left-3 top-3 size-5 text-soft" /><Input id={id} type="search" value={q} onChange={(e) => setQ(e.target.value)} className="pl-10" maxLength={60} /></div>}</Field>
    <Field label={t.category}>{(id) => <Select id={id} value={sp.get("category") ?? ""} onChange={(e) => set("category", e.target.value)}><option value="">{t.any}</option>{cats.map((c) => <option key={c.v} value={c.v}>{c.l}</option>)}</Select>}</Field>
    <Field label={t.brand}>{(id) => <Select id={id} value={sp.get("brand") ?? ""} onChange={(e) => set("brand", e.target.value)}><option value="">{t.any}</option>{brands.map((b) => <option key={b}>{b}</option>)}</Select>}</Field>
    <Field label={t.sort} className="col-span-2 lg:col-span-1">{(id) => <Select id={id} value={sp.get("sort") ?? ""} onChange={(e) => set("sort", e.target.value)}><option value="">{t.newest}</option><option value="name">{t.az}</option><option value="price">{t.low}</option><option value="price-desc">{t.high}</option></Select>}</Field>
  </form>;
}
