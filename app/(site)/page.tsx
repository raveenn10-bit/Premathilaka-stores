import { Droplets, Smartphone, Store, Wifi, Zap } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { preload } from "react-dom";
import { CategoryTile, Marquee, MemberCard, Places, Promo, SectionHead, Steps, Trust } from "@/components/site/parts";
import { ProductCard, ShowCard } from "@/components/site/product";
import { CARD, ProductRail, Rail, SeenRail } from "@/components/site/rail";
import { Stage } from "@/components/site/stage";
import { Button } from "@/components/ui";
import { mediaUrl } from "@/lib/identity";
import { money } from "@/lib/money";
import { loyaltyRule } from "@/lib/server/routes/loyalty";
import { brief, shopBanners, shopCategories, shopProducts, shopShowcase, type ShopQuery } from "@/lib/server/routes/public";
import { member, site, waLink } from "@/lib/server/site";

export const metadata: Metadata = { alternates: { canonical: "/" } };
export default async function Home() {
  const { t, lang, business, website, name, pick, branch } = await site();
  const [me, d] = await Promise.all([member(), brief(`home:${branch}`, async () => {
    const [banners, cats, rule, show] = await Promise.all([shopBanners(), shopCategories(), loyaltyRule(), website.showcase_enabled === false ? [] : shopShowcase({ per: 10 })]), live = cats.some((c) => c.n), row = (o: ShopQuery) => shopProducts({ limit: 12, count: false, branch, ...o }).then((r) => r.items);
    // Nothing is on sale yet: skip the queries that can only come back empty.
    const [deals, featured, popular, ...rows] = live ? await Promise.all([row({ offers: true }), row({ featured: true }), row({ popular: true }), ...cats.filter((c) => c.n).slice(0, 9).map((c) => row({ category: c.slug }))]) : [[], [], []];
    return { banners, cats, rule, show, deals, featured, popular, byCat: rows.flat() };
  })]);
  const { banners, cats, rule, show } = d, wa = business.whatsapp ? waLink(business.whatsapp) : null, at = (p: string) => banners.find((b) => b.placement === p), offers = banners.filter((b) => b.placement === "hero"), stage = banners.filter((b) => b.placement === "stage" && b.r2_key), gap = "mt-14 sm:mt-24", ruleOn = rule.approved && rule.earn_spend_cents && rule.redeem_cents_per_point;
  const shelves = cats.map((c) => ({ c, sale: d.byCat.filter((p) => p.category_slug === c.slug), ask: show.filter((p) => p.category_slug === c.slug) })).map((x) => ({ ...x, n: x.sale.length + x.ask.length })).filter((x) => x.n > 1);
  const shelf = ({ c, sale, ask }: (typeof shelves)[number]) => <div key={c.slug} className={`later ${gap}`}><Rail title={pick(c.name, c.name_si)} href={`/products?category=${c.slug}`} item={CARD}>{[...sale.map((p) => <ProductCard key={p.id} p={p} t={t} lang={lang} />), ...ask.slice(0, Math.max(0, 12 - sale.length)).map((p) => <ShowCard key={p.id} p={p} t={t} lang={lang} wa={wa} />)]}</Rail></div>;
  if (stage[0]) preload(mediaUrl(stage[0].r2_key!), { as: "image", fetchPriority: "high", media: "(min-width: 1024px)" } as Parameters<typeof preload>[1]);
  return <>
    {stage.length ? <Stage t={t} name={name} wa={wa} slides={stage.map((b) => ({ id: b.id, word: b.word, title: pick(b.title, b.title_si)!, body: pick(b.body, b.body_si), cta: pick(b.cta, b.cta_si), link: b.link, image: b.r2_key!, mobile: b.mobile_key }))} /> : <h1 className="sr-only">{name}</h1>}
    <Trust t={t} delivery={!!website.delivery_enabled} />
    <section className="wrap mt-10 sm:mt-14"><SectionHead title={t.catsT} href="/products" link={t.all} /><ul data-stagger className="snap-row -mx-5 grid! grid-flow-col grid-rows-3 gap-2.5 px-5 pb-1 [grid-auto-columns:62vw] sm:[grid-auto-columns:260px] lg:mx-0 lg:grid-flow-row lg:auto-cols-auto lg:grid-cols-5 lg:grid-rows-none lg:gap-3.5 lg:px-0">{cats.map((c) => <li key={c.slug} className="snap-start"><CategoryTile c={c} name={pick(c.name, c.name_si)!} /></li>)}</ul></section>
    <ProductRail title={t.deals} href="/offers" items={d.deals} className={gap} />
    <ProductRail title={t.featuredT} href="/products" items={d.featured} className={gap} />
    {offers.length > 0 && <Rail title={t.bannersT} className={gap} item="w-[84vw] sm:w-[70vw] lg:w-[calc(50%-8px)]">{offers.map((b) => <Promo key={b.id} b={b} className="h-full" plain />)}</Rail>}
    {shelves.slice(0, 3).map(shelf)}
    <div className={gap}><Marquee words={cats.map((c) => pick(c.name, c.name_si)!)} /></div>
    {(at("bakery") || at("essentials")) && <section className={`wrap later grid gap-4 ${gap} ${at("bakery") && at("essentials") ? "lg:grid-cols-[1.65fr_1fr]" : ""}`}><Promo b={at("bakery")} tall /><Promo b={at("essentials")} poster /></section>}
    {shelves.slice(3, 6).map(shelf)}
    <ProductRail title={t.popular} href="/products?sort=popular" items={d.popular} className={gap} />
    <div className={`later ${gap}`}><Steps t={t} /></div>
    {shelves.slice(6, 9).map(shelf)}
    <section className={`${gap} later relative overflow-hidden bg-[radial-gradient(ellipse_45%_90%_at_82%_50%,#4ca52a99,transparent),linear-gradient(115deg,#06281a,#0b5a33)] text-white`}><div className="wrap grid items-center gap-10 py-14 sm:py-20 lg:grid-cols-[1.1fr_1fr] lg:gap-16"><div data-reveal><h2 className="display text-[32px] font-extrabold sm:text-[54px]">{t.loyaltyTitle}</h2><p className="mt-4 max-w-lg text-lg text-white/85">{t.loyaltyBody}</p><p className="mt-4 max-w-lg text-lg font-semibold text-turmeric">{ruleOn ? `${rule.earn_points} ${rule.earn_points === 1 ? t.points.replace(/s$/, "") : t.points} ${t.per} ${money(rule.earn_spend_cents)}. ${money(rule.redeem_cents_per_point)} ${t.eachPoint}.` : t.loyaltyPending}</p><div className="mt-7 flex flex-wrap gap-3"><Button asChild size="lg" variant="accent" className="rounded-full"><Link href="/account">{t.seeBalance}</Link></Button><Button asChild size="lg" className="rounded-full bg-white/12 text-white hover:bg-white/20"><Link href="/loyalty">{t.howTitle}</Link></Button></div></div><div data-reveal className="grid justify-items-center lg:justify-items-end"><div className="w-full max-w-[420px] -rotate-6 transition-transform duration-500 hover:rotate-0"><div style={{ animation: "float 7s ease-in-out infinite" }}><MemberCard name={name} me={me} t={t} /></div></div></div></div></section>
    <section className={`wrap later ${gap}`}><SectionHead title={t.serviceTitle} href="/services" link={t.services} /><p className="mb-5 flex items-center gap-3 rounded-2xl bg-amber-soft px-5 py-4 font-semibold text-amber-ink"><Store className="size-6 shrink-0" />{t.counterOnly}</p><ul data-stagger className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">{([[Smartphone, t.reload], [Zap, t.electricity], [Droplets, t.water], [Wifi, t.telecom]] as const).map(([I, l]) => <li key={l}><Link href="/services" className="group flex h-full flex-col gap-8 rounded-3xl bg-sunk p-5 transition-colors duration-300 hover:bg-brand hover:text-white sm:p-7"><I className="size-9 text-fresh transition-transform duration-300 group-hover:scale-110 group-hover:text-turmeric" strokeWidth={1.5} /><b className="mt-auto text-lg leading-tight sm:text-xl">{l}</b></Link></li>)}</ul><p className="mt-4 text-soft">{t.serviceAsk}</p></section>
    <SeenRail kind="recommend" className={gap} />
    <section className={`wrap later ${gap}`}><SectionHead title={t.visit} href="/contact" link={t.contact} /><Places /></section>
  </>;
}
