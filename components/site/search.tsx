"use client";
import { Search, ShoppingBasket } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/client";
import { thumbUrl } from "@/lib/identity";
import type { ShopProduct } from "@/lib/server/routes/public";
import { useShop } from "./cart";
import { Price, productName } from "./product";
import { Sheet } from "./sheet";

export interface Cat { slug: string; name: string; img?: string | null }
interface Found { products: ShopProduct[]; categories: { slug: string; name: string; name_si: string | null }[]; brands: string[] }
function useSuggest(q: string) {
  const [r, set] = useState<Found | null>(null);
  useEffect(() => { const v = q.trim(); if (!v) { set(null); return; } const c = { live: true }, x = setTimeout(() => api<Found>(`/public/suggest?q=${encodeURIComponent(v)}`).then((d) => c.live && set(d)).catch(() => {}), 180); return () => { c.live = false; clearTimeout(x); }; }, [q]);
  return r;
}
function Results({ q, r, cats, done }: { q: string; r: Found | null; cats: Cat[]; done: () => void }) {
  const { t, lang } = useShop(), head = "mb-1.5 mt-5 text-sm font-semibold text-soft first:mt-0", chip = "inline-flex min-h-11 items-center rounded-lg border border-line px-4 text-[15px] font-medium hover:border-brand";
  if (!q.trim()) return <><p className={head}>{t.catsT}</p><div className="flex flex-wrap gap-2">{cats.map((c) => <Link key={c.slug} href={`/products?category=${c.slug}`} onClick={done} className={chip}>{c.name}</Link>)}</div></>;
  if (!r) return <div className="grid gap-3" aria-hidden="true">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-14" />)}</div>;
  const none = !r.products.length && !r.categories.length && !r.brands.length;
  return <div role="status">{none && <p className="py-6 text-center"><b className="block text-lg">{t.noResults}</b><span className="text-soft">{t.noResultsBody}</span></p>}
    {r.categories.length > 0 && <><p className={head}>{t.category}</p><div className="flex flex-wrap gap-2">{r.categories.map((c) => <Link key={c.slug} href={`/products?category=${c.slug}`} onClick={done} className={chip}>{(lang === "si" && c.name_si) || c.name}</Link>)}</div></>}
    {r.brands.length > 0 && <><p className={head}>{t.brands}</p><div className="flex flex-wrap gap-2">{r.brands.map((b) => <Link key={b} href={`/products?brand=${encodeURIComponent(b)}`} onClick={done} className={chip}>{b}</Link>)}</div></>}
    {r.products.length > 0 && <><p className={head}>{t.products}</p><ul>{r.products.map((p) => <li key={p.id}><Link href={`/products/${p.slug}`} onClick={done} className="flex items-center gap-3 rounded-lg p-1.5 hover:bg-sunk"><span className="grid size-14 shrink-0 place-items-center rounded-md border border-line bg-white">{p.image ? <img src={thumbUrl(p.image)} alt="" width={56} height={56} className="size-full object-contain p-1" /> : <ShoppingBasket className="size-6 text-brand/30" />}</span><span className="min-w-0 flex-1"><span className="line-clamp-1 font-semibold">{productName(p, lang)}</span><span className="text-sm text-soft">{p.pack_size}</span></span><Price p={p} t={t} /></Link></li>)}</ul><Link href={`/products?q=${encodeURIComponent(q.trim())}`} onClick={done} className="mt-3 inline-flex min-h-11 items-center font-semibold text-brand underline underline-offset-4">{t.seeAllFor} “{q.trim()}”</Link></>}</div>;
}
const field = "h-12 w-full rounded-full border border-line bg-sunk pl-11 pr-4 text-base outline-none focus:border-brand focus:bg-card";
export function DeskSearch({ cats }: { cats: Cat[] }) {
  const { t } = useShop(), [q, setQ] = useState(""), [open, setOpen] = useState(false), router = useRouter(), path = usePathname(), box = useRef<HTMLFormElement>(null), r = useSuggest(open ? q : "");
  useEffect(() => setOpen(false), [path]);
  return <form ref={box} role="search" className="relative w-full" onSubmit={(e) => { e.preventDefault(); setOpen(false); router.push(`/products${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ""}`); }} onBlur={(e) => { if (!box.current?.contains(e.relatedTarget as Node)) setOpen(false); }} onKeyDown={(e) => e.key === "Escape" && setOpen(false)}>
    <Search className="pointer-events-none absolute left-3.5 top-3.5 size-5 text-soft" /><input type="search" aria-label={t.searchHint} placeholder={t.searchHint} value={q} maxLength={60} onFocus={() => setOpen(true)} onChange={(e) => { setQ(e.target.value); setOpen(true); }} className={field} />
    {open && <div tabIndex={-1} className="absolute inset-x-0 top-full z-50 mt-2 max-h-[70vh] animate-[rise_.16s_ease-out] overflow-y-auto rounded-xl border border-line bg-card p-4 shadow-xl outline-none"><Results q={q} r={r} cats={cats} done={() => setOpen(false)} /></div>}
  </form>;
}
export function SearchOverlay({ open, onClose, cats }: { open: boolean; onClose: () => void; cats: Cat[] }) {
  const { t } = useShop(), [q, setQ] = useState(""), router = useRouter(), r = useSuggest(open ? q : "");
  return <Sheet open={open} onClose={onClose} side="full" title={t.search} close={t.close} head={<form role="search" className="relative -ml-1" onSubmit={(e) => { e.preventDefault(); onClose(); router.push(`/products${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ""}`); }}><Search className="pointer-events-none absolute left-3.5 top-3.5 size-5 text-soft" /><input autoFocus type="search" enterKeyHint="search" aria-label={t.searchHint} placeholder={t.searchHint} value={q} maxLength={60} onChange={(e) => setQ(e.target.value)} className={field} /></form>}><Results q={q} r={r} cats={cats} done={onClose} /></Sheet>;
}
