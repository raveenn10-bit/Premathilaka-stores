import { ChevronDown, Phone, Store } from "lucide-react";
import Link from "next/link";
import { shopBranches } from "@/lib/server/routes/public";
import { site, telText, waLink } from "@/lib/server/site";
import { Facebook, WhatsApp } from "./glyphs";
import { maps } from "./parts";

export async function Footer({ cats }: { cats: { slug: string; name: string }[] }) {
  const [{ t, business: b, name }, branches] = await Promise.all([site(), shopBranches()]);
  const places = branches.length ? branches.map((x) => ({ id: x.id, text: x.address, url: x.map_url || maps(x.address) })) : b.address ? [{ id: "main", text: b.address, url: maps(b.address) }] : [], hours = branches.find((x) => x.hours)?.hours;
  const round = "grid size-11 place-items-center rounded-full bg-white/10 transition-colors hover:bg-turmeric hover:text-turmeric-ink", link = "inline-flex min-h-11 items-center text-white/80 hover:text-white hover:underline lg:min-h-9", h = "text-[17px] font-bold";
  const groups: [string, string[][]][] = [[t.catsT, cats.map((c) => [`/products?category=${c.slug}`, c.name])], [t.info, [["/about", t.about], ["/branches", t.branches], ["/offers", t.offers], ["/services", t.services], ["/contact", t.contact]]], [t.care, [["/account", t.account], ["/account#purchases", t.ordersT], ["/wishlist", t.wishlist], ["/loyalty", t.loyalty]]]];
  const List = ({ ls, two }: { ls: string[][]; two?: boolean }) => <ul className={two ? "grid grid-cols-2 gap-x-6" : ""}>{ls.map(([href, l]) => <li key={href}><Link href={href} className={link}>{l}</Link></li>)}</ul>;
  return <footer className="mt-14 bg-deep pb-[calc(88px+env(safe-area-inset-bottom))] text-white sm:mt-20 lg:pb-0"><div className="wrap">
    <div className="grid gap-x-10 pt-10 lg:grid-cols-[1.25fr_1.5fr_.8fr_.9fr] lg:pb-12 lg:pt-14">
      <div className="pb-7 lg:pb-0"><Link href="/" aria-label={name} className="inline-block rounded-xl bg-white p-2.5"><img src={b.logo_key ? `/media/${b.logo_key}` : "/images/shop/logo.webp"} alt={name} width={660} height={455} loading="lazy" className="h-20 w-auto object-contain" /></Link>
        <h2 className={`${h} mt-5`}>{t.reach}</h2>{hours && <p className="mt-1 text-white/80">{hours}</p>}
        <address className="mt-1 not-italic">{b.phone && <a href={`tel:${b.phone}`} className="flex min-h-11 items-center gap-3 font-semibold hover:underline"><Phone className="size-5 shrink-0 text-turmeric" />{telText(b.phone)}</a>}{places.map((p) => <a key={p.id} href={p.url} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center gap-3 hover:underline"><Store className="size-5 shrink-0 text-turmeric" />{p.text}</a>)}</address>
        <ul className="mt-3 flex gap-2.5">{b.facebook && <li><a href={b.facebook} target="_blank" rel="noopener noreferrer" aria-label={t.facebook} className={round}><Facebook className="size-5" /></a></li>}{b.whatsapp && <li><a href={waLink(b.whatsapp)} target="_blank" rel="noopener noreferrer" aria-label={t.whatsapp} className={round}><WhatsApp className="size-5" /></a></li>}</ul></div>
      {groups.map(([title, ls], i) => <nav key={title} aria-label={title} className="border-t border-white/15 lg:border-0"><details className="fold lg:hidden"><summary className={`${h} flex min-h-13 cursor-pointer items-center justify-between`}>{title}<ChevronDown className="size-5 transition-[rotate] duration-200" /></summary><div className="pb-4"><List ls={ls} two={!i} /></div></details><div className="hidden lg:block"><h2 className={`${h} mb-2`}>{title}</h2><List ls={ls} two={!i} /></div></nav>)}
    </div>
    <div className="flex flex-col gap-1 border-t border-white/15 py-5 text-[14px] text-white/75 lg:flex-row lg:justify-between"><p>© {new Date().getFullYear()} {name}. {t.rights}</p><p>{t.builtBy} <a className="font-semibold text-white underline underline-offset-2" href="https://harshapex.com.lk" target="_blank" rel="noopener">Harsh Apex Digital Solutions</a></p></div>
  </div></footer>;
}
