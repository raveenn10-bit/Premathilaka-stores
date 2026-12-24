import type { ReactNode } from "react";
import { preload } from "react-dom";
import { ShopProvider } from "@/components/site/cart";
import { Footer } from "@/components/site/footer";
import { Header } from "@/components/site/header";
import { catImg } from "@/components/site/parts";
import { Motion, PageIn } from "@/components/site/motion";
import { brief, shopBranches, shopCategories } from "@/lib/server/routes/public";
import { member, site, telText, waLink } from "@/lib/server/site";

export const dynamic = "force-dynamic";
export default async function SiteLayout({ children }: { children: ReactNode }) {
  const [{ t, lang, business: b, name, website, branch, pick }, cats, branches, me] = await Promise.all([site(), brief("cats", shopCategories), brief("branches", shopBranches), member()]);
  const ld = { "@context": "https://schema.org", "@type": "GroceryStore", name: b.name, alternateName: b.name_si ?? undefined, telephone: b.phone ?? undefined, address: b.address ? { "@type": "PostalAddress", streetAddress: b.address, addressLocality: "Hanwella", addressCountry: "LK" } : undefined, sameAs: b.facebook ? [b.facebook] : undefined };
  const names = cats.map((c) => ({ slug: c.slug, name: pick(c.name, c.name_si)!, img: catImg(c.icon) }));
  preload("/fonts/jakarta.woff2", { as: "font", type: "font/woff2", crossOrigin: "anonymous" });
  return <Motion><ShopProvider t={t} lang={lang} whatsapp={b.whatsapp ?? ""} ordering={website.ordering_enabled && !!b.whatsapp} branch={branches.some((x) => x.id === branch) ? branch : ""}>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
    <Header name={name} logo={b.logo_key ? `/media/${b.logo_key}` : "/images/shop/logo-mark.webp"} cats={names} branches={branches.map(({ id, name: n }) => ({ id, name: n }))} phone={b.phone ? { href: `tel:${b.phone}`, text: telText(b.phone) } : null} wa={b.whatsapp ? waLink(b.whatsapp) : null} me={me && { name: me.name, points: me.points }} />
    <main id="main" className="min-h-[60vh]"><PageIn>{children}</PageIn></main>
    <Footer cats={names} />
  </ShopProvider></Motion>;
}
