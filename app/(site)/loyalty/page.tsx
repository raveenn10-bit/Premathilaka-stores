import type { Metadata } from "next";
import Link from "next/link";
import { PageHead, SectionHead } from "@/components/site/parts";
import { Button } from "@/components/ui";
import { money } from "@/lib/money";
import { all } from "@/lib/server/db";
import { loyaltyRule } from "@/lib/server/routes/loyalty";
import { site } from "@/lib/server/site";
export const metadata: Metadata = { title: "Loyalty points" };
export default async function Loyalty() {
  const [{ t }, r, tiers] = await Promise.all([site(), loyaltyRule(), all("SELECT name,min_lifetime_points m FROM membership_tiers ORDER BY m")]);
  return <><PageHead title={t.loyaltyTitle}>{t.loyaltyBody}</PageHead><div className="wrap mt-12 grid gap-14 lg:grid-cols-2">
    <section><SectionHead title={t.howTitle} /><ol className="border-t border-line">{[t.how1, t.how2, t.how3].map((s, i) => <li key={s} className="flex gap-5 border-b border-line py-5 text-lg"><span className="display num text-3xl text-brand">{i + 1}</span>{s}</li>)}</ol><Button asChild className="mt-7" size="lg"><Link href="/account">{t.seeBalance}</Link></Button></section>
    <section>{r.approved && r.earn_spend_cents && r.redeem_cents_per_point ? <dl className="grid gap-6 rounded-xl bg-turmeric p-7 text-lg text-turmeric-ink sm:p-10"><div><dt className="font-semibold">{t.earn}</dt><dd className="display text-3xl">{r.earn_points} {t.points} {t.per} {money(r.earn_spend_cents)}</dd></div><div><dt className="font-semibold">{t.redeem}</dt><dd className="display text-3xl">{money(r.redeem_cents_per_point)} {t.eachPoint}</dd></div>{r.expiry_days && <div><dt className="font-semibold">{t.expiry}</dt><dd className="display text-3xl">{r.expiry_days} {t.days}</dd></div>}</dl> : <><img src="/images/loyalty-cards.webp" alt="" className="aspect-[4/3] w-full rounded-xl object-cover" /><p className="mt-5 text-xl font-semibold">{t.loyaltyPending}</p></>}
      {tiers.length > 0 && <><h2 className="mt-10 text-xl font-bold">{t.levels}</h2><ul className="mt-2">{tiers.map((x) => <li key={x.name} className="flex justify-between border-b border-line py-3"><b>{x.name}</b><span className="num">{x.m.toLocaleString()} {t.points} {t.from}</span></li>)}</ul></>}</section></div></>;
}
