import Link from "next/link";
import type { ReactNode } from "react";
import { ListProvider } from "@/components/site/cart";
import { Header } from "@/components/site/header";
import { Motion } from "@/components/site/motion";
import { site, telText, waLink } from "@/lib/server/site";

export const dynamic = "force-dynamic";
export default async function SiteLayout({ children }: { children: ReactNode }) {
  const { t, lang, business: b, name, website } = await site();
  const ld = { "@context": "https://schema.org", "@type": "GroceryStore", name: b.name, alternateName: b.name_si ?? undefined, telephone: b.phone ?? undefined, address: b.address ? { "@type": "PostalAddress", streetAddress: b.address, addressLocality: "Hanwella", addressCountry: "LK" } : undefined, sameAs: b.facebook ? [b.facebook] : undefined };
  const col = "flex min-h-9 items-center text-white/80 hover:text-white hover:underline";
  return <Motion><ListProvider t={t} whatsapp={b.whatsapp ?? ""} ordering={website.ordering_enabled && !!b.whatsapp} shop={name}>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
    <Header t={t} lang={lang} name={name} logo={b.logo_key ? `/media/${b.logo_key}` : null} />
    <main id="main" className="page-in min-h-[60vh]">{children}</main>
    <footer className="mt-24 bg-[#122d21] text-white"><div className="wrap grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr]">
      <div><p className="display text-3xl">{name}</p><p className="mt-3 max-w-xs text-white/80">{b.address}</p></div>
      <nav aria-label={t.products}>{[["/products", t.products], ["/offers", t.offers], ["/loyalty", t.loyalty], ["/services", t.services], ["/about", t.about]].map(([h, l]) => <Link key={h} href={h} className={col}>{l}</Link>)}</nav>
      <div>{b.phone && <a className={col} href={`tel:${b.phone}`}>{t.call}: {telText(b.phone)}</a>}{b.whatsapp && <a className={col} href={waLink(b.whatsapp)} target="_blank" rel="noopener noreferrer">{t.whatsapp}: {telText(b.whatsapp)}</a>}{b.facebook && <a className={col} href={b.facebook} target="_blank" rel="noopener noreferrer">{t.facebook}</a>}<Link className={col} href="/branches">{t.branches}</Link></div>
    </div><div className="border-t border-white/15"><div className="wrap flex flex-wrap justify-between gap-2 py-5 text-sm text-white/70"><p>© {new Date().getFullYear()} {name}. {t.rights}</p><p>{t.builtBy} <a className="font-semibold text-white underline underline-offset-2" href="https://harshapex.com.lk" target="_blank" rel="noopener">Harsh Apex Digital Solutions</a></p></div></div></footer>
  </ListProvider></Motion>;
}
