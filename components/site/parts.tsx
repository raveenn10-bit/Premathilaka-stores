import { Beef, CookingPot, MapPin, Phone, ShoppingBasket, Snowflake, Zap } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "@/components/ui";
import { cn } from "@/lib/cn";
import { mediaUrl } from "@/lib/identity";
import { shopBranches, type ShopBanner, type ShopCategory } from "@/lib/server/routes/public";
import { site, telText, waLink } from "@/lib/server/site";
import { WhatsApp } from "./glyphs";

export const PageHead = ({ title, children }: { title: string; children?: ReactNode }) => <div className="border-b border-line bg-brand-soft"><div className="wrap py-8 sm:py-12"><h1 className="display text-[30px] font-extrabold text-deep sm:text-5xl">{title}</h1>{children && <div className="mt-3 max-w-2xl text-lg text-soft">{children}</div>}</div></div>;
export const SectionHead = ({ title, href, link }: { title: string; href?: string; link?: string }) => <div className="mb-6 flex items-end justify-between gap-4"><h2 className="display text-[23px] sm:text-[32px]">{title}</h2>{href && <Link href={href} className="inline-flex min-h-11 shrink-0 items-center font-semibold text-brand underline underline-offset-4">{link}</Link>}</div>;
export const maps = (a: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(a)}`;

/** Categories without a real photograph get a plain icon rather than a borrowed picture. */
const ICONS = { "energy-drinks": Zap, "frozen-foods": Snowflake, "meat-sausages": Beef, "sauces-jams": CookingPot };
export function CategoryTile({ c, name, on }: { c: ShopCategory; name: string; on?: boolean }) {
  const I = ICONS[c.slug as keyof typeof ICONS] ?? ShoppingBasket;
  return <Link href={`/products?category=${c.slug}`} aria-current={on ? "true" : undefined} className="group block text-center"><span className={cn("mx-auto grid aspect-square w-full place-items-center overflow-hidden rounded-full bg-brand-soft ring-2 ring-transparent transition-shadow group-hover:ring-fresh group-hover:ring-offset-2 group-hover:ring-offset-paper", on && "ring-brand ring-offset-2 ring-offset-paper")}>{c.icon ? <img src={c.icon.includes("/") ? mediaUrl(c.icon) : `/images/cat-${c.icon}.webp`} alt="" width={280} height={280} loading="lazy" className="size-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.08]" /> : <I className="size-2/5 text-brand transition-transform duration-500 group-hover:scale-110" strokeWidth={1.3} />}</span><span className="mt-2.5 block text-[14px] font-semibold leading-tight sm:text-[15px]">{name}</span></Link>;
}
const TONE = { light: "bg-[#dfe6cf] text-deep", cream: "bg-[#f0e4d6] text-deep", dark: "bg-deep text-white" };
export async function Promo({ b, className, tall, poster, stack }: { b: ShopBanner | undefined; className?: string; tall?: boolean; poster?: boolean; stack?: boolean }) {
  if (!b) return null;
  const { pick, t } = await site();
  // An upright picture with its empty space at the top: words above, goods below.
  if (poster && b.r2_key) return <Link data-reveal href={b.link || "/products"} className={cn("group relative isolate block aspect-[4/5] overflow-hidden rounded-xl lg:aspect-auto lg:min-h-[560px]", TONE[b.tone], className)}><img src={mediaUrl(b.r2_key)} alt="" loading="lazy" className="absolute inset-0 -z-20 size-full object-cover object-bottom transition-transform duration-700 ease-out group-hover:scale-[1.03]" /><span className={cn("absolute inset-x-0 top-0 -z-10 h-3/5 bg-gradient-to-b to-transparent", b.tone === "dark" ? "from-deep/85 via-deep/45" : "from-white/85 via-white/40")} /><span className="block p-6 sm:p-8"><span className="display block text-[30px] font-extrabold sm:text-[38px]">{pick(b.title, b.title_si)}</span>{pick(b.body, b.body_si) && <span className="mt-2 block max-w-[17rem] text-[17px]">{pick(b.body, b.body_si)}</span>}<span className="mt-3 inline-flex min-h-11 items-center font-bold underline decoration-turmeric decoration-2 underline-offset-[6px]">{pick(b.cta, b.cta_si) || t.shop}</span></span></Link>;
  return <Link data-reveal href={b.link || "/products"} className={cn("group relative isolate flex flex-col overflow-hidden rounded-xl", tall ? "lg:min-h-[400px]" : "lg:min-h-[320px]", TONE[b.tone], className)}>
    {b.r2_key && <span className={cn("relative block aspect-[16/9] overflow-hidden", !stack && "lg:absolute lg:inset-0 lg:-z-10 lg:aspect-auto")}><picture>{b.mobile_key && <source media="(max-width: 1023px)" srcSet={mediaUrl(b.mobile_key)} />}<img src={mediaUrl(b.r2_key)} alt="" loading="lazy" data-drift className={cn("size-full object-cover", !stack && "object-right")} /></picture><span className={cn("absolute inset-0 hidden bg-gradient-to-r to-transparent to-60%", !stack && "lg:block", b.tone === "dark" ? "from-deep/90 via-deep/45" : b.tone === "light" ? "from-[#dfe6cf]/95 via-[#dfe6cf]/60" : "from-[#f5eadd]/90 via-[#f5eadd]/35")} /></span>}
    <span className={cn("flex flex-1 flex-col items-start justify-end p-5 sm:p-8", tall && "lg:justify-start", !stack && "lg:max-w-[52%]")}><span className="display block text-[24px] font-extrabold sm:text-[32px]">{pick(b.title, b.title_si)}</span>{pick(b.body, b.body_si) && <span className="mt-2 block max-w-sm opacity-80">{pick(b.body, b.body_si)}</span>}<span className="mt-4 inline-flex min-h-11 items-center font-bold underline decoration-2 underline-offset-[6px] group-hover:decoration-fresh">{pick(b.cta, b.cta_si) || t.shop}</span></span></Link>;
}
/** Branches the owner has published; until then, the confirmed business address. */
export async function Places() {
  const [{ t, business, name }, branches] = await Promise.all([site(), shopBranches()]);
  const list = branches.length ? branches : business.address ? [{ id: "main", name, address: business.address, phone: business.phone, whatsapp: business.whatsapp, hours: null, map_url: null }] : [];
  return <div className="grid gap-4 md:grid-cols-2">{list.map((b) => <article key={b.id} data-reveal className="rounded-xl border border-line bg-card p-6 sm:p-8"><h3 className="display text-2xl">{b.name}</h3>
    <address className="mt-2 text-lg not-italic text-soft">{b.address}</address>{b.hours && <p className="mt-2"><b>{t.hours}:</b> {b.hours}</p>}
    <div className="mt-6 flex flex-wrap gap-2"><Button asChild><a href={b.map_url || maps(b.address)} target="_blank" rel="noopener noreferrer"><MapPin className="size-4" />{t.directions}</a></Button>{b.phone && <Button asChild variant="outline"><a href={`tel:${b.phone}`}><Phone className="size-4" />{telText(b.phone)}</a></Button>}{b.whatsapp && <Button asChild variant="outline"><a href={waLink(b.whatsapp)} target="_blank" rel="noopener noreferrer"><WhatsApp className="size-4" />{t.whatsapp}</a></Button>}</div></article>)}</div>;
}
export const MemberCard = ({ name, me, t, big }: { name: string; me: { name: string; no: string; points: number } | null; t: { points: string; member: string; join: string; cardName: string }; big?: boolean }) => <div className={cn("relative isolate flex aspect-[1.586] w-full flex-col justify-between overflow-hidden rounded-2xl bg-deep p-5 text-white shadow-[0_24px_50px_-24px_rgb(16_59_41/.8)] sm:p-7", big ? "max-w-[460px]" : "max-w-[420px]")}>
  <svg viewBox="0 0 420 265" aria-hidden="true" className="absolute inset-0 -z-10 size-full" preserveAspectRatio="none"><path d="M250 0C210 90 260 170 420 190V0Z" fill="#174a35" /><path d="M320 0c-20 60 15 105 100 118V0Z" fill="#64a846" opacity=".55" /><path d="M0 262h420v3H0z" fill="#e9b949" /></svg>
  <p className="display text-lg font-extrabold sm:text-xl">{name}</p><div>{me ? <p className="num text-[clamp(30px,9vw,46px)] font-bold leading-none">{me.points.toLocaleString()} <span className="text-base font-medium">{t.points}</span></p> : <p className="text-xl font-semibold">{t.cardName}</p>}<p className="mt-3 flex justify-between gap-3 text-sm text-white/85"><span className="truncate">{me ? me.name : t.join}</span><span className="num shrink-0">{me?.no}</span></p></div></div>;
