import { ShoppingBasket } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/cn";
import { mediaUrl } from "@/lib/identity";
import { money } from "@/lib/money";
import type { ShopProduct } from "@/lib/server/routes/public";
import type { Lang, Text } from "@/lib/site-text";
import { AddButton } from "./cart";

export const productName = (p: ShopProduct, lang: Lang) => (lang === "si" && p.name_si) || (p.brand && p.brand !== p.name && !p.name.startsWith(p.brand) ? `${p.brand} ${p.name}` : p.name);

export function ProductPhoto({ p, lang, className, eager }: { p: ShopProduct; lang: Lang; className?: string; eager?: boolean }) {
  return <div className={cn("grid aspect-square place-items-center overflow-hidden bg-white", className)}>{p.image
    ? <img src={mediaUrl(p.image)} alt={productName(p, lang)} width={600} height={600} loading={eager ? "eager" : "lazy"} decoding="async" className="size-full object-contain p-3 transition-transform duration-300 group-hover:scale-[1.04]" />
    : <ShoppingBasket className="size-14 text-[#1b4332]/25" strokeWidth={1.25} aria-hidden="true" />}</div>;
}
export function PriceTag({ p, t, big }: { p: ShopProduct; t: Text; big?: boolean }) {
  if (p.price_cents == null) return <span className={cn("tag inline-block bg-white px-2 py-0.5 text-[#1b4332]", big ? "text-lg" : "text-sm")}>{t.askPrice}</span>;
  return <span className="inline-flex flex-wrap items-center gap-x-2"><span className={cn("tag inline-block px-2", big ? "py-1 text-3xl" : "py-0.5 text-[15px]", p.offer_cents != null && "bg-[#b3341c] text-white")}>{money(p.offer_cents ?? p.price_cents)}{p.uom === "kg" && " / kg"}</span>{p.offer_cents != null && <s className={cn("num", big ? "text-lg text-soft" : "text-xs text-white/80")}><span className="sr-only">{t.was} </span>{money(p.price_cents)}</s>}</span>;
}
/** Goods stand on a shelf; the green edge below carries the price tag, as in the shop. */
export function ProductCard({ p, t, lang }: { p: ShopProduct; t: Text; lang: Lang }) {
  const name = productName(p, lang);
  return <article className="group flex h-full flex-col">
    <Link href={`/products/${p.slug}`} className="block" tabIndex={-1} aria-hidden="true"><ProductPhoto p={p} lang={lang} className="rounded-t-lg" /></Link>
    <div className="flex min-h-9 items-center bg-[#1b4332] px-2.5 py-1.5"><PriceTag p={p} t={t} /></div>
    <div className="flex flex-1 flex-col gap-3 pt-2.5"><h3 className="flex-1 font-semibold leading-snug"><Link href={`/products/${p.slug}`} className="hover:underline">{name}</Link>{p.pack_size && <span className="block text-sm font-normal text-soft">{p.pack_size}</span>}</h3><AddButton item={{ id: p.id, name, detail: p.pack_size ?? "", price: p.offer_cents ?? p.price_cents }} /></div>
  </article>;
}
export const ProductGrid = ({ items, t, lang }: { items: ShopProduct[]; t: Text; lang: Lang }) => <div className="grid grid-cols-2 gap-x-4 gap-y-9 sm:grid-cols-3 lg:grid-cols-4 lg:gap-x-6">{items.map((p) => <ProductCard key={p.id} p={p} t={t} lang={lang} />)}</div>;
