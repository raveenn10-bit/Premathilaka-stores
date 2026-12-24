"use client";
import { ArrowLeft, ArrowRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { api } from "@/lib/client";
import { cn } from "@/lib/cn";
import type { ShopProduct } from "@/lib/server/routes/public";
import { useShop } from "./cart";
import { ProductCard } from "./product";

/** A native scroll-snap row: swipes on a phone, arrows on a desktop, and works without JavaScript. */
export function Rail({ title, href, children, item, className }: { title: ReactNode; href?: string; children: ReactNode[]; item: string; className?: string }) {
  const { t } = useShop(), row = useRef<HTMLUListElement>(null), [at, setAt] = useState({ l: false, r: false });
  useEffect(() => { const e = row.current!, f = () => setAt({ l: e.scrollLeft > 8, r: e.scrollLeft + e.clientWidth < e.scrollWidth - 8 }); f(); e.addEventListener("scroll", f, { passive: true }); const o = new ResizeObserver(f); o.observe(e); return () => { e.removeEventListener("scroll", f); o.disconnect(); }; }, [children.length]);
  const go = (d: number) => row.current!.scrollBy({ left: d * row.current!.clientWidth * 0.8, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }), b = "hidden size-11 place-items-center rounded-full border border-line bg-card transition-opacity hover:border-brand disabled:opacity-35 md:grid";
  return <section className={cn("wrap", className)}><div className="mb-4 flex items-center gap-2.5 sm:mb-5"><h2 className="display mr-auto text-[22px] font-extrabold sm:text-[30px]">{title}</h2>{href && <Link href={href} className="inline-flex min-h-11 shrink-0 items-center px-1 text-[15px] font-semibold text-brand underline decoration-1 underline-offset-4 hover:decoration-2">{t.all}</Link>}{(at.l || at.r) && <><button type="button" className={b} disabled={!at.l} aria-label={t.left} onClick={() => go(-1)}><ArrowLeft className="size-5" /></button><button type="button" className={b} disabled={!at.r} aria-label={t.right} onClick={() => go(1)}><ArrowRight className="size-5" /></button></>}</div>
    <ul ref={row} data-stagger className="snap-row -mx-5 gap-3 px-5 pb-2 sm:gap-4">{children.map((c, i) => <li key={i} className={cn("shrink-0 snap-start", item)}>{c}</li>)}</ul></section>;
}
export const CARD = "w-[44vw] max-w-[230px] sm:w-[30%] sm:max-w-none lg:w-[calc((100%-64px)/5)] xl:w-[calc((100%-80px)/6)]";
export function ProductRail({ title, href, items, className }: { title: string; href?: string; items: ShopProduct[]; className?: string }) {
  const { t, lang } = useShop();
  return items.length ? <Rail title={title} href={href} item={CARD} className={className}>{items.map((p) => <ProductCard key={p.id} p={p} t={t} lang={lang} />)}</Rail> : null;
}
/** Rows built from what this visitor looked at. The list stays on the device. */
export function SeenRail({ kind, not, className }: { kind: "recent" | "recommend"; not?: string; className?: string }) {
  const { t, seen, ready } = useShop(), [items, set] = useState<ShopProduct[]>([]), ids = seen.filter((x) => x !== not).join();
  useEffect(() => { if (!ready || !ids) return; let live = true; api<{ items: ShopProduct[] }>(kind === "recent" ? `/public/products?ids=${ids}` : `/public/recommend?viewed=${ids}`).then((r) => { if (!live) return; const o = ids.split(","); set(kind === "recent" ? r.items.sort((a, b) => o.indexOf(a.id) - o.indexOf(b.id)) : r.items); }).catch(() => {}); return () => { live = false; }; }, [ids, kind, ready]);
  return <ProductRail title={kind === "recent" ? t.recent : t.recommended} items={items} className={className} />;
}
export function MarkSeen({ id }: { id: string }) { const { see, ready } = useShop(); useEffect(() => { if (ready) see(id); }, [id, ready, see]); return null; }
