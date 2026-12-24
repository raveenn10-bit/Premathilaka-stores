import type { Metadata } from "next";
import { PageHead } from "@/components/site/parts";
import { ProductGrid } from "@/components/site/product";
import { Empty } from "@/components/ui";
import { shopProducts } from "@/lib/server/routes/public";
import { site } from "@/lib/server/site";
export const metadata: Metadata = { title: "Offers", alternates: { canonical: "/offers" } };
export default async function Offers() {
  const [{ t, lang }, r] = await Promise.all([site(), shopProducts({ offers: true, limit: 60 })]);
  return <><PageHead title={t.offersTitle} /><div className="wrap mt-10">{r.items.length ? <ProductGrid items={r.items} t={t} lang={lang} /> : <Empty title={t.noOffers}>{t.noOffersBody}</Empty>}</div></>;
}
