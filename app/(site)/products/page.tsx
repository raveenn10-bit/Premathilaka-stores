import type { Metadata } from "next";
import Link from "next/link";
import { Filters } from "@/components/site/filters";
import { PageHead } from "@/components/site/parts";
import { ProductGrid } from "@/components/site/product";
import { Button, Empty } from "@/components/ui";
import { shopBrands, shopCategories, shopProducts } from "@/lib/server/routes/public";
import { site } from "@/lib/server/site";

export const metadata: Metadata = { title: "Products", alternates: { canonical: "/products" } };
export default async function Products({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const p = await searchParams, page = Math.max(1, Number(p.page) || 1), q = String(p.q ?? "").slice(0, 60);
  const [{ t, lang, pick }, cats, brands, list] = await Promise.all([site(), shopCategories(), shopBrands(), shopProducts({ q, category: p.category, brand: p.brand, sort: p.sort, page })]);
  const filtered = !!(q || p.category || p.brand), url = (n: number) => `/products?${new URLSearchParams({ ...(Object.fromEntries(Object.entries(p).filter(([, v]) => typeof v === "string")) as Record<string, string>), page: String(n) })}`, cat = cats.find((c) => c.slug === p.category);
  return <><PageHead title={cat ? pick(cat.name, cat.name_si)! : t.products} />
    <div className="wrap mt-8"><Filters t={t} cats={cats.map((c) => ({ v: c.slug, l: pick(c.name, c.name_si)! }))} brands={brands.map((b) => b.brand)} />
      <p className="mb-6 mt-5 text-soft" role="status">{list.total} {t.results}</p>
      {list.items.length ? <ProductGrid items={list.items} t={t} lang={lang} /> : filtered ? <Empty title={t.noResults} action={<Button asChild variant="outline"><Link href="/products">{t.clear}</Link></Button>}>{t.noResultsBody}</Empty> : <Empty title={t.noProducts}>{t.noProductsBody}</Empty>}
      {list.pages > 1 && <nav aria-label={t.page} className="mt-12 flex items-center justify-center gap-4">{page > 1 && <Button asChild variant="outline"><Link href={url(page - 1)}>{t.prev}</Link></Button>}<span className="num">{t.page} {page} / {list.pages}</span>{page < list.pages && <Button asChild variant="outline"><Link href={url(page + 1)}>{t.next}</Link></Button>}</nav>}
    </div></>;
}
