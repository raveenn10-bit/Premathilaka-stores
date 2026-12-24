import { MapPin, Phone } from "lucide-react";
import type { Metadata } from "next";
import { WhatsApp } from "@/components/site/glyphs";
import { maps, PageHead } from "@/components/site/parts";
import { site, telText, waLink } from "@/lib/server/site";
export const metadata: Metadata = { title: "Contact", alternates: { canonical: "/contact" } };
export default async function Contact() {
  const { t, business: b } = await site();
  const rows = [b.whatsapp && { I: WhatsApp, l: t.whatsapp, v: telText(b.whatsapp), h: waLink(b.whatsapp) }, b.phone && { I: Phone, l: t.phone, v: telText(b.phone), h: `tel:${b.phone}` }, b.address && { I: MapPin, l: t.address, v: b.address, h: maps(b.address) }].filter((x) => !!x);
  return <><PageHead title={t.contact}>{t.visitBody}</PageHead><ul className="wrap mt-8">{rows.map(({ I, l, v, h }) => <li key={l} className="border-b border-line"><a href={h} {...(h.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})} className="group flex items-center gap-5 py-6"><I className="size-7 shrink-0 text-brand" /><span><span className="block text-soft">{l}</span><span className="display block text-2xl group-hover:underline sm:text-4xl">{v}</span></span></a></li>)}</ul></>;
}
