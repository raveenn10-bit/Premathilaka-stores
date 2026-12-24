import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AddButton } from "@/components/site/cart";
import { SectionHead } from "@/components/site/parts";
import { PriceTag, ProductGrid, productName, ProductPhoto } from "@/components/site/product";
import { mediaUrl } from "@/lib/identity";
import { shopProduct, shopProducts } from "@/lib/server/routes/public";
import { site } from "@/lib/server/site";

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
  const { t, lang, pick } = await site(), name = productName(p, lang), more = p.category_slug ? (await shopProducts({ category: p.category_slug, limit: 5 })).items.filter((x) => x.id !== p.id).slice(0, 4) : [], price = p.offer_cents ?? p.price_cents;
  const ld = { "@context": "https://schema.org", "@type": "Product", name: productName(p, "en"), brand: p.brand ? { "@type": "Brand", name: p.brand } : undefined, image: p.image ? mediaUrl(p.image) : undefined, offers: price != null ? { "@type": "Offer", price: (price / 100).toFixed(2), priceCurrency: "LKR" } : undefined };
  return <div className="wrap pt-6"><script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
    <Link href={p.category_slug ? `/products?category=${p.category_slug}` : "/products"} className="inline-flex min-h-11 items-center font-semibold text-brand underline underline-offset-4">{p.category_slug ? pick(p.category_name, p.category_name_si) : t.back}</Link>
    <div className="mt-3 grid gap-8 md:grid-cols-2 lg:gap-16"><div><ProductPhoto p={p} lang={lang} eager className="rounded-t-lg" /><div className="rail" /></div>
      <div className="md:py-8"><h1 className="display text-4xl sm:text-5xl">{name}</h1><p className="mt-2 text-lg text-soft">{[p.brand, p.pack_size].filter(Boolean).join(" · ")}</p><div className="my-7"><PriceTag p={p} t={t} big /></div><AddButton full item={{ id: p.id, name, detail: p.pack_size ?? "", price }} /><p className="mt-3 text-sm text-soft">{t.totalNote}</p>{pick(p.description, p.description_si) && <p className="mt-7 max-w-prose whitespace-pre-line text-lg">{pick(p.description, p.description_si)}</p>}</div></div>
    {more.length > 0 && <section className="mt-20"><SectionHead title={t.related} /><ProductGrid items={more} t={t} lang={lang} /></section>}</div>;
}
