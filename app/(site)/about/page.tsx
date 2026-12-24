import type { Metadata } from "next";
import { PageHead, Places, SectionHead } from "@/components/site/parts";
import { site } from "@/lib/server/site";
export const metadata: Metadata = { title: "About us", alternates: { canonical: "/about" } };
export default async function About() {
  const { t, website, pick } = await site();
  return <><PageHead title={t.about} /><div className="wrap mt-10"><div className="grid items-center gap-8 lg:grid-cols-[1.1fr_1fr] lg:gap-14"><p className="max-w-prose whitespace-pre-line text-xl leading-relaxed">{pick(website.about, website.about_si) || t.aboutBody}</p><figure><img src="/images/shop/gallery/grocery-still-life.webp" alt="" loading="lazy" className="aspect-[3/2] w-full rounded-2xl object-cover" /><figcaption className="mt-2 text-sm text-soft">{t.illus}</figcaption></figure></div><section className="mt-16"><SectionHead title={t.visit} /><Places /></section></div></>;
}
