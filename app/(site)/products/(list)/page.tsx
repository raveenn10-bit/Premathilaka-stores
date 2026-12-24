import type { Metadata } from "next";
import Link from "next/link";
import { Filters } from "@/components/site/filters";
import { CategoryTile, PageHead } from "@/components/site/parts";
import { ProductGrid } from "@/components/site/product";
import { Button, Empty } from "@/components/ui";
import { shopBrands, shopCategories, shopProducts } from "@/lib/server/routes/public";
import { site } from "@/lib/server/site";

type P = { searchParams: Promise<Record<string, string | undefined>> };
export async function generateMetadata({ searchParams }: P): Promise<Metadata> {
  const p = await searchParams, cat = p.category ? (await shopCategories()).find((c) => c.slug === p.category) : null;
  return { title: cat?.name ?? "Products", description: `${cat?.name ?? "Groceries, bakery and dairy"} at Premathilaka Stores, Hanwella.`, alternates: { canonical: cat ? `/products?category=${cat.slug}` : "/products" }, robots: p.q ? { index: false } : undefined };
}
export default async function Products({ searchParams }: P) {
  const p = await searchParams, page = Math.max(1, Number(p.page) || 1), q = String(p.q ?? "").slice(0, 60), { t, lang, pick, branch } = await site();
  const [cats, brands, list] = await Promise.all([shopCategories(), shopBrands(), shopProducts({ q, category: p.category, brand: p.brand, sort: p.sort, page, branch, limit: 30 })]);
  const filtered = !!(q || p.category || p.brand), url = (n: number) => `/products?${new URLSearchParams({ ...(Object.fromEntries(Object.entries(p).filter(([, v]) => typeof v === "string")) as Record<string, string>), page: String(n) })}`, cat = cats.find((c) => c.slug === p.category);
  return <><PageHead title={q ? `“${q}”` : cat ? pick(cat.name, cat.name_si)! : p.brand || t.products} />
    <nav aria-label={t.catsT} className="wrap mt-6"><ul className="snap-row -mx-5 gap-3 px-5 py-2 sm:gap-4">{cats.map((c) => <li key={c.slug} className="w-[19vw] max-w-[84px] shrink-0 snap-start sm:w-[84px] [&_span:last-child]:text-[12px]"><CategoryTile c={c} name={pick(c.name, c.name_si)!} on={c.slug === p.category} /></li>)}</ul></nav>
    <div className="wrap mt-6"><Filters total={list.total} cats={cats.map((c) => ({ v: c.slug, l: pick(c.name, c.name_si)! }))} brands={brands.map((b) => b.brand)} />
      <div className="mb-4 mt-5 flex min-h-11 items-center justify-between gap-4"><p className="text-soft" role="status">{list.total} {t.results}</p>{filtered && <Link href="/products" className="inline-flex min-h-11 items-center font-semibold text-brand underline underline-offset-4">{t.clear}</Link>}</div>
      {list.items.length ? <ProductGrid items={list.items} t={t} lang={lang} /> : filtered && cats.some((c) => c.n) ? <Empty title={t.noResults} action={<Button asChild variant="outline"><Link href="/products">{t.clear}</Link></Button>}>{t.noResultsBody}</Empty> : <Empty title={t.noProducts}>{t.noProductsBody}</Empty>}
      {list.pages > 1 && <nav aria-label={t.page} className="mt-12 flex items-center justify-center gap-4">{page > 1 && <Button asChild variant="outline"><Link href={url(page - 1)}>{t.prev}</Link></Button>}<span className="num">{t.page} {page} / {list.pages}</span>{page < list.pages && <Button asChild variant="outline"><Link href={url(page + 1)}>{t.next}</Link></Button>}</nav>}
    </div></>;
}
