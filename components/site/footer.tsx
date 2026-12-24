import { Phone, Store } from "lucide-react";
import Link from "next/link";
import { shopBranches } from "@/lib/server/routes/public";
import { site, telText, waLink } from "@/lib/server/site";
import { Facebook, WhatsApp } from "./glyphs";
import { maps } from "./parts";

export async function Footer({ cats }: { cats: { slug: string; name: string }[] }) {
  const [{ t, business: b, name }, branches] = await Promise.all([site(), shopBranches()]);
  const places = branches.length ? branches.map((x) => ({ id: x.id, text: x.address, url: x.map_url || maps(x.address) })) : b.address ? [{ id: "main", text: b.address, url: maps(b.address) }] : [], hours = branches.find((x) => x.hours)?.hours;
  const round = "grid size-13 place-items-center rounded-full bg-sunk transition-[background-color,color,translate] hover:-translate-y-1 hover:bg-brand hover:text-white", box = "flex min-h-13 w-full items-center gap-5 rounded-lg px-4 py-2.5", link = "inline-flex min-h-10 items-center text-soft hover:text-ink hover:underline", h = "display text-[21px] font-bold sm:text-2xl";
  return <footer className="mt-20 border-t border-line bg-card pb-24 sm:mt-28 lg:pb-0"><div className="wrap">
    <nav aria-label={t.catsT} className="border-b border-line py-9 sm:py-12"><h2 className={h}>{t.catsT}</h2><ul className="snap-row -mx-5 mt-3 gap-7 px-5">{cats.map((c) => <li key={c.slug} className="shrink-0"><Link href={`/products?category=${c.slug}`} className={`${link} whitespace-nowrap text-[15px]`}>{c.name}</Link></li>)}</ul></nav>
    <div className="mx-auto grid max-w-[620px] justify-items-center pt-12 sm:pt-16">
      <Link href="/" aria-label={name}><img src={b.logo_key ? `/media/${b.logo_key}` : "/images/logo.webp"} alt={name} width={660} height={452} loading="lazy" className="h-36 w-auto object-contain sm:h-44" /></Link>
      <ul className="mt-6 flex gap-3">{b.facebook && <li><a href={b.facebook} target="_blank" rel="noopener noreferrer" aria-label={t.facebook} className={round}><Facebook className="size-6" /></a></li>}{b.whatsapp && <li><a href={waLink(b.whatsapp)} target="_blank" rel="noopener noreferrer" aria-label={t.whatsapp} className={round}><WhatsApp className="size-6" /></a></li>}{b.phone && <li><a href={`tel:${b.phone}`} aria-label={t.callUs} className={round}><Phone className="size-[22px]" /></a></li>}</ul>
      <h2 className={`${h} mt-10 flex flex-wrap items-center justify-center gap-3`}>{t.reach}{hours && <span className="bg-brand px-2 py-1 font-sans text-[15px] font-semibold tracking-normal text-white">{hours}</span>}</h2>
      <address className="mt-5 grid w-full max-w-[380px] gap-3 text-[17px] not-italic">{b.phone && <a href={`tel:${b.phone}`} className={`${box} border border-ink/60 hover:border-brand`}><Phone className="size-5 shrink-0 fill-current" />{telText(b.phone)}</a>}{places.map((p) => <a key={p.id} href={p.url} target="_blank" rel="noopener noreferrer" className={`${box} bg-sunk hover:bg-brand-soft`}><Store className="size-6 shrink-0" />{p.text}</a>)}</address>
    </div>
    <div className="mx-auto grid max-w-[820px] grid-cols-2 gap-6 py-12 sm:gap-24 sm:py-14">{[[t.info, [["/about", t.about], ["/branches", t.branches], ["/offers", t.offers], ["/services", t.services], ["/contact", t.contact]]], [t.care, [["/account", t.account], ["/account#purchases", t.ordersT], ["/wishlist", t.wishlist], ["/loyalty", t.loyalty]]]].map(([title, ls], i) => <nav key={i} aria-label={title as string} className={i ? "sm:justify-self-end" : ""}><h2 className={h}>{title as string}</h2><ul className="mt-3">{(ls as string[][]).map(([href, l]) => <li key={href}><Link href={href} className={link}>{l}</Link></li>)}</ul></nav>)}</div>
    <div className="border-t border-line py-7 text-center text-[15px] text-soft"><p>© {new Date().getFullYear()} {name}. {t.rights}</p><p className="mt-1">{t.builtBy} <a className="font-semibold text-brand underline underline-offset-2" href="https://harshapex.com.lk" target="_blank" rel="noopener">Harsh Apex Digital Solutions</a></p></div>
  </div></footer>;
}
