import { MapPin, MessageCircle, Phone } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "@/components/ui";
import { shopBranches } from "@/lib/server/routes/public";
import { site, telText, waLink } from "@/lib/server/site";

export const PageHead = ({ title, children }: { title: string; children?: ReactNode }) => <div className="bg-[#1b4332] text-white"><div className="wrap py-10 sm:py-14"><h1 className="display text-4xl sm:text-6xl">{title}</h1>{children && <div className="mt-3 max-w-2xl text-lg text-white/85">{children}</div>}</div><div className="rail rounded-none" /></div>;
export const SectionHead = ({ title, href, link }: { title: string; href?: string; link?: string }) => <div className="mb-7 flex items-end justify-between gap-4"><h2 className="display text-3xl sm:text-[42px]">{title}</h2>{href && <Link href={href} className="shrink-0 py-2 font-semibold text-brand underline decoration-2 underline-offset-4">{link}</Link>}</div>;
export const maps = (a: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(a)}`;

/** Branches the owner has published; until then, the confirmed business address. */
export async function Places() {
  const [{ t, business, name }, branches] = await Promise.all([site(), shopBranches()]);
  const list = branches.length ? branches : business.address ? [{ id: "main", name, address: business.address, phone: business.phone, whatsapp: business.whatsapp, hours: null, map_url: null }] : [];
  return <div className="grid gap-5 md:grid-cols-2">{list.map((b) => <article key={b.id} className="border-t-[6px] border-[#1b4332] bg-card p-6 sm:p-8"><h3 className="display text-2xl sm:text-3xl">{b.name}</h3>
    <address className="mt-3 text-lg not-italic text-soft">{b.address}</address>{b.hours && <p className="mt-2"><b>{t.hours}:</b> {b.hours}</p>}
    <div className="mt-6 flex flex-wrap gap-2"><Button asChild><a href={b.map_url || maps(b.address)} target="_blank" rel="noopener noreferrer"><MapPin className="size-4" />{t.directions}</a></Button>{b.phone && <Button asChild variant="outline"><a href={`tel:${b.phone}`}><Phone className="size-4" />{telText(b.phone)}</a></Button>}{b.whatsapp && <Button asChild variant="outline"><a href={waLink(b.whatsapp)} target="_blank" rel="noopener noreferrer"><MessageCircle className="size-4" />{t.whatsapp}</a></Button>}</div></article>)}</div>;
}
