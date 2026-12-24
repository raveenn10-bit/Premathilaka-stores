import type { Metadata } from "next";
import Link from "next/link";
import { Filters } from "@/components/site/filters";
import { catImg, PageHead } from "@/components/site/parts";
import { ProductGrid, ShowCard } from "@/components/site/product";
import { CARD, Rail } from "@/components/site/rail";
import { Button, Empty } from "@/components/ui";
import { cn } from "@/lib/cn";
import { brief, shopBrands, shopCategories, shopProducts, shopShowcase } from "@/lib/server/routes/public";
import { site, waLink } from "@/lib/server/site";

type P = { searchParams: Promise<Record<string, string | undefined>> };
export async function generateMetadata({ searchParams }: P): Promise<Metadata> {
  const p = await searchParams, cat = p.category ? (await shopCategories()).find((c) => c.slug === p.category) : null;
  return { title: cat?.name ?? "Products", description: `${cat?.name ?? "Groceries, bakery and dairy"} at Premathilaka Stores, Hanwella.`, alternates: { canonical: cat ? `/products?category=${cat.slug}` : "/products" }, robots: p.q ? { index: false } : undefined };
}
export default async function Products({ searchParams }: P) {
  const p = await searchParams, page = Math.max(1, Number(p.page) || 1), q = String(p.q ?? "").slice(0, 60), { t, lang, pick, branch, business, website } = await site();
  const [cats, brands, list, show] = await Promise.all([brief("cats", shopCategories), shopBrands(), shopProducts({ q, category: p.category, brand: p.brand, sort: p.sort, page, branch, limit: 30 }), website.showcase_enabled === false || page > 1 || p.offers ? [] : shopShowcase({ q, category: p.category, brand: p.brand, per: q || p.category || p.brand ? 60 : 12 })]);
  const filtered = !!(q || p.category || p.brand), url = (n: number) => `/products?${new URLSearchParams({ ...(Object.fromEntries(Object.entries(p).filter(([, v]) => typeof v === "string")) as Record<string, string>), page: String(n) })}`, cat = cats.find((c) => c.slug === p.category), wa = business.whatsapp ? waLink(business.whatsapp) : null, card = (x: (typeof show)[number]) => <ShowCard key={x.id} p={x} t={t} lang={lang} wa={wa} />;
  return <><PageHead title={q ? `“${q}”` : cat ? pick(cat.name, cat.name_si)! : p.brand || t.products} />
    <nav aria-label={t.catsT} className="wrap mt-6"><ul className="snap-row -mx-5 gap-2 px-5 py-1">{cats.map((c) => { const on = c.slug === p.category, src = catImg(c.icon); return <li key={c.slug} className="shrink-0 snap-start"><Link href={on ? "/products" : `/products?category=${c.slug}`} aria-current={on ? "true" : undefined} className={cn("inline-flex min-h-12 items-center gap-2 rounded-full border py-1 pl-1 pr-4 text-[14px] font-semibold transition-colors", on ? "border-brand bg-brand text-white" : "border-line bg-card hover:border-fresh")}>{src && <img src={src} alt="" width={40} height={40} loading="lazy" className="size-10 rounded-full object-cover" />}{pick(c.name, c.name_si)}</Link></li>; })}</ul></nav>
    <div className="wrap mt-6"><Filters total={list.total + show.length} cats={cats.map((c) => ({ v: c.slug, l: pick(c.name, c.name_si)! }))} brands={brands.map((b) => b.brand)} />
      <div className="mb-4 mt-5 flex min-h-11 items-center justify-between gap-4"><p className="text-soft" role="status">{list.total + show.length} {t.results}</p>{filtered && <Link href="/products" className="inline-flex min-h-11 items-center font-semibold text-brand underline underline-offset-4">{t.clear}</Link>}</div>
      {list.items.length ? <ProductGrid items={list.items} t={t} lang={lang} /> : show.length ? null : filtered && cats.some((c) => c.n) ? <Empty title={t.noResults} action={<Button asChild variant="outline"><Link href="/products">{t.clear}</Link></Button>}>{t.noResultsBody}</Empty> : <Empty title={t.noProducts}>{t.noProductsBody}</Empty>}
      {show.length > 0 && filtered && <section className={list.items.length ? "mt-14" : ""}><h2 className="display text-2xl font-extrabold">{t.rangeT}</h2><p className="mb-5 mt-1 text-soft">{t.rangeB}</p><div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">{show.map(card)}</div></section>}
      {list.pages > 1 && <nav aria-label={t.page} className="mt-12 flex items-center justify-center gap-4">{page > 1 && <Button asChild variant="outline"><Link href={url(page - 1)}>{t.prev}</Link></Button>}<span className="num">{t.page} {page} / {list.pages}</span>{page < list.pages && <Button asChild variant="outline"><Link href={url(page + 1)}>{t.next}</Link></Button>}</nav>}
    </div>
    {show.length > 0 && !filtered && cats.map((c) => ({ c, items: show.filter((x) => x.category_slug === c.slug) })).filter((x) => x.items.length > 1).map(({ c, items }, i) => <div key={c.slug} className={cn("later", i || list.items.length ? "mt-12 sm:mt-16" : "")}><Rail title={pick(c.name, c.name_si)} href={`/products?category=${c.slug}`} item={CARD}>{items.map(card)}</Rail></div>)}</>;
}
