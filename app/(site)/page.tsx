import { Droplets, Smartphone, Wifi, Zap } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { WhatsApp } from "@/components/site/glyphs";
import { Hero } from "@/components/site/hero";
import { CategoryTile, MemberCard, Places, Promo, SectionHead } from "@/components/site/parts";
import { ProductRail, Rail, SeenRail } from "@/components/site/rail";
import { Button } from "@/components/ui";
import { money } from "@/lib/money";
import { loyaltyRule } from "@/lib/server/routes/loyalty";
import { shopBanners, shopCategories, shopProducts, type ShopQuery } from "@/lib/server/routes/public";
import { member, site, waLink } from "@/lib/server/site";

export const metadata: Metadata = { alternates: { canonical: "/" } };
export default async function Home() {
  const { t, business, name, pick, branch } = await site(), row = (o: ShopQuery) => shopProducts({ limit: 12, count: false, branch, ...o }).then((r) => r.items);
  const [banners, cats, me, rule, deals, featured, fresh, popular, choc, snacks, bakery, drinks, dairy] = await Promise.all([shopBanners(), shopCategories(), member(), loyaltyRule(), row({ offers: true }), row({ featured: true }), row({}), row({ popular: true }), row({ category: "chocolates", limit: 6 }), row({ category: "snacks-confectionery", limit: 6 }), row({ category: "bakery-bread" }), row({ category: "beverages" }), row({ category: "dairy-products" })]);
  const wa = business.whatsapp ? waLink(business.whatsapp) : null, hero = banners.filter((b) => b.placement === "hero"), at = (p: string) => banners.find((b) => b.placement === p), gap = "mt-14 sm:mt-20", ruleOn = rule.approved && rule.earn_spend_cents && rule.redeem_cents_per_point, pair = at("bakery") && at("essentials");
  return <>
    {hero.length ? <Hero t={t} slides={hero.map((b) => ({ id: b.id, tone: b.tone, title: pick(b.title, b.title_si)!, body: pick(b.body, b.body_si), cta: pick(b.cta, b.cta_si), link: b.link, image: b.r2_key, mobile: b.mobile_key }))} /> : <h1 className="sr-only">{name}</h1>}
    <Rail title={t.catsT} href="/products" className="mt-10 sm:mt-14" item="w-[25vw] max-w-[132px] sm:w-[132px]">{cats.map((c) => <CategoryTile key={c.slug} c={c} name={pick(c.name, c.name_si)!} />)}</Rail>
    <ProductRail title={t.deals} href="/offers" items={deals} className={gap} />
    {(at("bakery") || at("essentials")) && <section className={`wrap grid gap-4 ${gap} ${pair ? "lg:grid-cols-[1.65fr_1fr]" : ""}`}><Promo b={at("bakery")} tall /><Promo b={at("essentials")} poster /></section>}
    <ProductRail title={t.featuredT} href="/products" items={featured} className={gap} />
    <ProductRail title={t.arrivalsT} href="/products" items={fresh} className={gap} />
    {!fresh.length && <section className={`wrap ${gap}`}><div className="rounded-xl border border-line bg-card px-6 py-12 text-center"><h2 className="display text-[26px] sm:text-[32px]">{t.noProducts}</h2><p className="mx-auto mt-2 max-w-md text-soft">{t.noProductsBody}</p>{wa && <Button asChild className="mt-6"><a href={wa} target="_blank" rel="noopener noreferrer"><WhatsApp className="size-4" />{t.whatsapp}</a></Button>}</div></section>}
    <ProductRail title={t.popular} href="/products?sort=popular" items={popular} className={gap} />
    {(at("chocolates") || at("reload")) && <section className={`wrap grid gap-4 ${gap} ${at("chocolates") && at("reload") ? "lg:grid-cols-[1fr_1.65fr]" : ""}`}><Promo b={at("chocolates")} stack /><Promo b={at("reload")} /></section>}
    <ProductRail title={t.chocSnacks} href="/products?category=chocolates" items={[...choc, ...snacks]} className={gap} />
    <ProductRail title={t.bakery} href="/products?category=bakery-bread" items={bakery} className={gap} />
    <ProductRail title={t.drinks} href="/products?category=beverages" items={drinks} className={gap} />
    <ProductRail title={t.dairy} href="/products?category=dairy-products" items={dairy} className={gap} />
    <section className={`${gap} bg-brand text-white`}><div className="wrap grid items-center gap-9 py-12 sm:py-16 lg:grid-cols-[1.1fr_1fr] lg:gap-16"><div data-reveal><h2 className="display text-[30px] font-extrabold sm:text-[44px]">{t.loyaltyTitle}</h2><p className="mt-4 max-w-lg text-lg text-white/85">{t.loyaltyBody}</p><p className="mt-4 max-w-lg text-lg font-semibold text-turmeric">{ruleOn ? `${rule.earn_points} ${rule.earn_points === 1 ? t.points.replace(/s$/, "") : t.points} ${t.per} ${money(rule.earn_spend_cents)}. ${money(rule.redeem_cents_per_point)} ${t.eachPoint}.` : t.loyaltyPending}</p><div className="mt-7 flex flex-wrap gap-3"><Button asChild size="lg" variant="accent"><Link href="/account">{t.seeBalance}</Link></Button><Button asChild size="lg" className="bg-white/12 text-white hover:bg-white/20"><Link href="/loyalty">{t.howTitle}</Link></Button></div></div><div data-reveal className="grid justify-items-center lg:justify-items-end"><MemberCard name={name} me={me} t={t} /></div></div></section>
    {at("loyalty") && <section className={`wrap ${gap}`}><Promo b={at("loyalty")} /></section>}
    <section className={`wrap ${gap}`}><SectionHead title={t.serviceTitle} href="/services" link={t.services} /><ul data-stagger className="grid grid-cols-2 overflow-hidden rounded-xl border border-line bg-card lg:grid-cols-4 [&>li]:border-line [&>li:nth-child(-n+2)]:border-b [&>li:nth-child(odd)]:border-r lg:[&>li]:border-b-0! lg:[&>li:not(:last-child)]:border-r">{([[Smartphone, t.reload], [Zap, t.electricity], [Droplets, t.water], [Wifi, t.telecom]] as const).map(([I, l]) => <li key={l}><Link href="/services" className="flex h-full flex-col gap-6 p-5 hover:bg-brand-soft sm:p-7"><I className="size-8 text-fresh" strokeWidth={1.5} /><b className="mt-auto text-lg leading-tight">{l}</b></Link></li>)}</ul><p className="mt-4 text-soft">{t.serviceAsk} {t.counterOnly}</p>{at("utility") && <div className="mt-4"><Promo b={at("utility")} /></div>}</section>
    <SeenRail kind="recommend" className={gap} />
    <section className={`wrap ${gap}`}><SectionHead title={t.visit} href="/contact" link={t.contact} /><Places /></section>
  </>;
}
