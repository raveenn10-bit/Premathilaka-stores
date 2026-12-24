import type { Metadata } from "next";
import Link from "next/link";
import { MemberCard, PageHead, SectionHead } from "@/components/site/parts";
import { Button } from "@/components/ui";
import { money } from "@/lib/money";
import { all } from "@/lib/server/db";
import { loyaltyRule } from "@/lib/server/routes/loyalty";
import { member, site } from "@/lib/server/site";
export const metadata: Metadata = { title: "Loyalty points", alternates: { canonical: "/loyalty" } };
export default async function Loyalty() {
  const [{ t, name }, me, r, tiers] = await Promise.all([site(), member(), loyaltyRule(), all("SELECT name,min_lifetime_points m FROM membership_tiers ORDER BY m")]);
  return <><PageHead title={t.loyaltyTitle}>{t.loyaltyBody}</PageHead><div className="wrap mt-10 grid gap-12 lg:grid-cols-2 lg:gap-20">
    <section><SectionHead title={t.howTitle} /><ol className="border-t border-line">{[t.how1, t.how2, t.how3].map((s, i) => <li key={s} className="flex gap-5 border-b border-line py-5 text-lg"><span className="display num text-3xl font-extrabold text-fresh">{i + 1}</span>{s}</li>)}</ol><Button asChild className="mt-7" size="lg"><Link href="/account">{t.seeBalance}</Link></Button></section>
    <section><MemberCard name={name} me={me} t={t} big />{r.approved && r.earn_spend_cents && r.redeem_cents_per_point ? <dl className="mt-8 border-t border-line text-lg">{[[t.earn, `${r.earn_points} ${r.earn_points === 1 ? t.points.replace(/s$/, "") : t.points} ${t.per} ${money(r.earn_spend_cents)}`], [t.redeem, `${money(r.redeem_cents_per_point)} ${t.eachPoint}`], ...(r.expiry_days ? [[t.expiry, `${r.expiry_days} ${t.days}`]] : [])].map(([a, b]) => <div key={a} className="flex flex-wrap justify-between gap-x-6 border-b border-line py-4"><dt className="text-soft">{a}</dt><dd className="font-bold">{b}</dd></div>)}</dl> : <p className="mt-7 text-xl font-semibold">{t.loyaltyPending}</p>}
      {tiers.length > 0 && <><h2 className="mt-10 text-xl font-bold">{t.levels}</h2><ul className="mt-2">{tiers.map((x) => <li key={x.name} className="flex justify-between border-b border-line py-3"><b>{x.name}</b><span className="num">{x.m.toLocaleString()} {t.points} {t.from}</span></li>)}</ul></>}</section></div></>;
}
