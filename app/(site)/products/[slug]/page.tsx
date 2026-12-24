import { ChevronRight, MapPin } from "lucide-react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AddButton, WishButton } from "@/components/site/cart";
import { Gallery } from "@/components/site/gallery";
import { WhatsApp } from "@/components/site/glyphs";
import { cartItem, Price, productName, Stock } from "@/components/site/product";
import { MarkSeen, ProductRail, SeenRail } from "@/components/site/rail";
import { Button } from "@/components/ui";
import { mediaUrl } from "@/lib/identity";
import { shopAvailability, shopImages, shopProduct, shopProducts } from "@/lib/server/routes/public";
import { site, waLink } from "@/lib/server/site";

type P = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const p = await shopProduct((await params).slug);
  if (!p) return { title: "Not found", robots: { index: false } };
  const title = [productName(p, "en"), p.pack_size].filter(Boolean).join(" ");
  return { title, description: p.description ?? `${title} at Premathilaka Stores, Hanwella.`, alternates: { canonical: `/products/${p.slug}` }, openGraph: { title, images: [p.image ? mediaUrl(p.image) : "/og.png"] } };
}
export default async function Product({ params }: P) {
  const p = await shopProduct((await params).slug);
  if (!p) notFound();
  const [{ t, lang, pick, business }, images, places, more, h] = await Promise.all([site(), shopImages(p.id), shopAvailability(p.id), p.category_slug ? shopProducts({ category: p.category_slug, not: [p.id], limit: 12, count: false }).then((r) => r.items) : [], headers()]);
  const name = productName(p, lang), price = p.offer_cents ?? p.price_cents, origin = `https://${h.get("host")}`, url = `${origin}/products/${p.slug}`, cat = pick(p.category_name, p.category_name_si), text = pick(p.description, p.description_si);
  const ld = [{ "@context": "https://schema.org", "@type": "Product", name: productName(p, "en"), brand: p.brand ? { "@type": "Brand", name: p.brand } : undefined, image: p.image ? origin + mediaUrl(p.image) : undefined, offers: price != null ? { "@type": "Offer", url, price: (price / 100).toFixed(2), priceCurrency: "LKR", availability: p.in_stock == null ? undefined : `https://schema.org/${p.in_stock ? "InStock" : "OutOfStock"}` } : undefined },
    { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [["Products", "/products"], ...(p.category_slug ? [[p.category_name, `/products?category=${p.category_slug}`]] : []), [productName(p, "en"), `/products/${p.slug}`]].map(([n, u], i) => ({ "@type": "ListItem", position: i + 1, name: n, item: origin + u })) }];
  return <div className="pt-4 sm:pt-6"><MarkSeen id={p.id} /><script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
    <div className="wrap"><nav aria-label="Breadcrumb" className="flex min-h-11 flex-wrap items-center gap-1 text-[15px] text-soft"><Link href="/products" className="inline-flex min-h-11 items-center hover:underline">{t.products}</Link>{p.category_slug && <><ChevronRight className="size-4" /><Link href={`/products?category=${p.category_slug}`} className="inline-flex min-h-11 items-center hover:underline">{cat}</Link></>}</nav>
      <div className="mt-2 grid gap-7 md:grid-cols-2 lg:gap-16"><Gallery images={images.map((i) => i.r2_key)} name={name} />
        <div>{p.brand && <Link href={`/products?brand=${encodeURIComponent(p.brand)}`} className="inline-flex min-h-11 items-center font-semibold text-brand hover:underline">{p.brand}</Link>}<h1 className="display text-[30px] font-extrabold sm:text-[42px]">{name}</h1>{p.pack_size && <p className="mt-2 text-lg text-soft">{p.pack_size}</p>}<div className="mt-5"><Price p={p} t={t} big />{p.offer_ends && p.offer_cents != null && <p className="mt-1 text-soft">{t.until} {p.offer_ends}</p>}</div><div className="mt-3 [&_span]:text-[15px]"><Stock v={p.in_stock} t={t} /></div>
          <div className="mt-6"><AddButton full item={cartItem(p, lang)} out={p.in_stock === 0} /></div><div className="mt-3 flex flex-wrap gap-2">{business.whatsapp && <Button asChild variant="outline"><a href={waLink(business.whatsapp, `${name}${p.pack_size ? ` (${p.pack_size})` : ""}\n${url}`)} target="_blank" rel="noopener noreferrer"><WhatsApp className="size-4" />{t.ask}</a></Button>}<WishButton id={p.id} name={name} label /></div><p className="mt-4 text-sm text-soft">{t.totalNote}</p>
          {places.length > 0 && <section className="mt-7 border-t border-line pt-5"><h2 className="font-bold">{t.available}</h2><ul className="mt-2">{places.map((b) => <li key={b.id} className="flex items-center justify-between gap-3 border-b border-line py-3"><span className="inline-flex items-center gap-2"><MapPin className="size-4 text-soft" />{b.name}</span><Stock v={b.in_stock} t={t} /></li>)}</ul></section>}
          {text && <p className="mt-7 max-w-prose whitespace-pre-line text-lg">{text}</p>}</div></div></div>
    <ProductRail title={t.related} href={p.category_slug ? `/products?category=${p.category_slug}` : undefined} items={more} className="mt-16 sm:mt-20" /><SeenRail kind="recent" not={p.id} className="mt-16 sm:mt-20" /></div>;
}
