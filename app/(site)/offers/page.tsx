import type { Metadata } from "next";
import { PageHead } from "@/components/site/parts";
import { ProductGrid } from "@/components/site/product";
import { Empty } from "@/components/ui";
import { shopProducts } from "@/lib/server/routes/public";
import { site, telText, waLink } from "@/lib/server/site";
export const metadata: Metadata = { title: "Offers", alternates: { canonical: "/offers" } };
export default async function Offers() {
  const [{ t, lang, business: b }, r] = await Promise.all([site(), shopProducts({ offers: true, limit: 60 })]);
  return <><PageHead title={t.offersTitle} /><div className="wrap mt-10">{r.items.length ? <ProductGrid items={r.items} t={t} lang={lang} /> : <Empty title={t.noOffers}>{t.noOffersBody}</Empty>}</div>
    {b.phone && b.whatsapp && <section aria-label={t.bannersT} className="wrap mt-10 grid max-w-[1000px]! gap-4 sm:grid-cols-2">{[["ad-grocery", waLink(b.whatsapp), `${t.trustOrder}. ${t.trustPick}. ${telText(b.whatsapp)}`], ["ad-bills", "/services", `${t.serviceTitle}. ${telText(b.phone)}`]].map(([f, h, alt]) => <a key={f} href={h} {...(h.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})} data-reveal className="block overflow-hidden rounded-2xl border border-line"><img src={`/images/shop/${f}.webp`} alt={alt} width={1080} height={1350} loading="lazy" className="h-auto w-full" /></a>)}</section>}</>;
}
