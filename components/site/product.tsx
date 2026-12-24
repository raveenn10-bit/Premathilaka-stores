import { ShoppingBasket } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/cn";
import { thumbUrl } from "@/lib/identity";
import { money } from "@/lib/money";
import type { Showcase, ShopProduct } from "@/lib/server/routes/public";
import type { Lang, Text } from "@/lib/site-text";
import { AddButton, WishButton } from "./cart";
import { WhatsApp } from "./glyphs";

export const productName = (p: ShopProduct, lang: Lang) => (lang === "si" && p.name_si) || (p.brand && p.brand !== p.name && !p.name.startsWith(p.brand) ? `${p.brand} ${p.name}` : p.name);
export const cartItem = (p: ShopProduct, lang: Lang) => ({ id: p.id, slug: p.slug, name: productName(p, lang), detail: p.pack_size ?? "", price: p.offer_cents ?? p.price_cents, image: p.image });

export function Price({ p, t, big }: { p: ShopProduct; t: Text; big?: boolean }) {
  if (p.price_cents == null) return <p className={cn("font-semibold text-soft", big ? "text-xl" : "text-[15px]")}>{t.askPrice}</p>;
  const off = p.offer_cents != null;
  return <p className="flex flex-wrap items-baseline gap-x-2"><span className={cn("num font-bold tracking-tight", big ? "text-4xl" : "text-[17px]", off && "text-chili")}>{money(p.offer_cents ?? p.price_cents)}{p.uom === "kg" && <span className="text-[.7em] font-medium"> / kg</span>}</span>{off && <s className={cn("num text-soft", big ? "text-lg" : "text-[13px]")}><span className="sr-only">{t.was} </span>{money(p.price_cents)}</s>}</p>;
}
export function Stock({ v, t }: { v: 0 | 1 | null; t: Text }) {
  return <span className="inline-flex items-center gap-1.5 text-[13px] text-soft"><span className={cn("size-2 rounded-full", v === 1 ? "bg-fresh" : v === 0 ? "bg-chili" : "bg-turmeric")} />{v === 1 ? t.inStock : v === 0 ? t.outStock : t.askStock}</span>;
}
export function ProductCard({ p, t, lang }: { p: ShopProduct; t: Text; lang: Lang }) {
  const name = productName(p, lang), cut = p.offer_cents != null && p.price_cents ? Math.round((1 - p.offer_cents / p.price_cents) * 100) : 0;
  return <article className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-card transition-[box-shadow,translate,border-color] duration-300 hover:-translate-y-1 hover:border-fresh/50 hover:shadow-[0_18px_36px_-20px_rgb(6_40_26/.45)]">
    <Link href={`/products/${p.slug}`} tabIndex={-1} aria-hidden="true" className="grid aspect-square place-items-center overflow-hidden bg-white">{p.image ? <img src={thumbUrl(p.image)} alt="" width={340} height={340} loading="lazy" decoding="async" className={cn("size-full object-contain p-4 transition-transform duration-500 ease-out group-hover:scale-[1.05]", p.in_stock === 0 && "opacity-45")} /> : <ShoppingBasket className="size-14 text-brand/20" strokeWidth={1.2} />}</Link>
    {cut > 0 && <span className="num absolute left-2.5 top-2.5 rounded bg-chili px-2 py-0.5 text-[13px] font-bold text-white">−{cut}%</span>}<span className="absolute right-0.5 top-0.5"><WishButton id={p.id} name={name} /></span>
    <div className="flex flex-1 flex-col p-3 pt-1 sm:p-4 sm:pt-1">{p.brand && <p className="truncate text-[13px] text-soft">{p.brand}</p>}<h3 className="line-clamp-2 text-[15px] font-semibold leading-snug"><Link href={`/products/${p.slug}`} className="hover:underline">{name}</Link></h3><p className="mt-0.5 text-[13px] text-soft">{p.pack_size || "\u00a0"}</p><div className="mt-auto grid gap-2.5 pt-2.5"><Stock v={p.in_stock} t={t} /><Price p={p} t={t} /><AddButton item={cartItem(p, lang)} out={p.in_stock === 0} /></div></div>
  </article>;
}
/** Goods we stock but have not priced online: a photo and a question, sent on WhatsApp. */
export function ShowCard({ p, t, lang, wa }: { p: Showcase; t: Text; lang: Lang; wa: string | null }) {
  const name = (lang === "si" && p.name_si) || (p.brand && p.brand !== p.name ? `${p.brand} ${p.name}` : p.name), ask = `${name}${p.pack_size ? ` (${p.pack_size})` : ""}: ${t.askPrice}?`;
  return <article className="group flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-card transition-[box-shadow,translate,border-color] duration-300 hover:-translate-y-1 hover:border-fresh/50 hover:shadow-[0_18px_36px_-20px_rgb(6_40_26/.45)]"><div className="aspect-square overflow-hidden bg-white"><img src={thumbUrl(p.image)} alt={name} width={340} height={340} loading="lazy" decoding="async" className="size-full object-contain p-3 transition-transform duration-500 ease-out group-hover:scale-[1.07]" /></div>
    <div className="flex flex-1 flex-col p-3 pt-1 sm:p-4 sm:pt-1"><h3 className="line-clamp-2 text-[15px] font-semibold leading-snug">{name}</h3><p className="mt-0.5 text-[13px] text-soft">{p.pack_size?.startsWith("price variant") ? "" : p.pack_size}</p>{wa && <div className="mt-auto pt-3"><a href={`${wa}?text=${encodeURIComponent(ask)}`} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center justify-center gap-2 rounded-full bg-brand-soft px-3 text-[14px] font-bold text-brand transition-colors hover:bg-brand hover:text-white"><WhatsApp className="size-4 shrink-0" />{t.askPrice}</a></div>}</div></article>;
}
export const ProductGrid = ({ items, t, lang }: { items: ShopProduct[]; t: Text; lang: Lang }) => <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">{items.map((p) => <ProductCard key={p.id} p={p} t={t} lang={lang} />)}</div>;
export const GridSkeleton = () => <div aria-hidden="true" className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">{Array.from({ length: 10 }, (_, i) => <div key={i} className="overflow-hidden rounded-xl border border-line bg-card"><div className="skeleton aspect-square rounded-none" /><div className="grid gap-2 p-4"><div className="skeleton h-4 w-3/4" /><div className="skeleton h-4 w-1/3" /><div className="skeleton h-11" /></div></div>)}</div>;
