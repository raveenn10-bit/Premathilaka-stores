import type { Metadata } from "next";
import { PageHead, Places, SectionHead } from "@/components/site/parts";
import { site } from "@/lib/server/site";
export const metadata: Metadata = { title: "About us", alternates: { canonical: "/about" } };
export default async function About() {
  const { t, website, pick } = await site();
  return <><PageHead title={t.about} /><div className="wrap mt-12"><p className="max-w-prose whitespace-pre-line text-xl leading-relaxed">{pick(website.about, website.about_si) || t.aboutBody}</p><section className="mt-16"><SectionHead title={t.visit} /><Places /></section></div></>;
}
