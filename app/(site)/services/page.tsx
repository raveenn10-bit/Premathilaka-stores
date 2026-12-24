import { Check } from "lucide-react";
import type { Metadata } from "next";
import { PageHead, ShopIcon } from "@/components/site/parts";
import { shopBillers } from "@/lib/server/routes/public";
import { site } from "@/lib/server/site";
export const metadata: Metadata = { title: "Bill payments and reload", alternates: { canonical: "/services" } };
export default async function Services() {
  const [{ t, pick }, list] = await Promise.all([site(), shopBillers()]);
  const groups = ([["reload", t.reload, "mobile-reload"], ["electricity", t.electricity, "electricity"], ["water", t.water, "water"], ["telecom", t.telecom, "internet-telephone"], ["television", pick("Television", "රූපවාහිනී"), null], ["other", pick("Other", "වෙනත්"), null]] as const).map(([k, l, I], i) => ({ k, l, I, main: i < 4, items: list.filter((b) => b.category === k) })).filter((g) => g.main || g.items.length);
  return <><PageHead title={t.serviceTitle}>{t.serviceBody}</PageHead><div className="wrap mt-10"><p className="rounded-lg bg-amber-soft px-5 py-4 text-lg font-semibold text-amber-ink">{t.counterOnly}</p><div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">{groups.map(({ k, l, I, items }) => <section key={k} className="rounded-xl border border-line bg-card p-6">{I && <ShopIcon n={I} className="size-16" />}<h2 className="display mt-6 text-2xl">{l}</h2>{items.length ? <ul className="mt-2">{items.map((b) => <li key={b.name} className="border-b border-line py-3 last:border-0">{b.name}</li>)}</ul> : <p className="mt-2 text-soft">{t.serviceAsk}</p>}</section>)}</div><section className="mt-10 rounded-xl bg-sunk p-6 sm:p-8"><h2 className="display text-2xl">{t.slipT}</h2><ul className="mt-4 grid gap-3 sm:grid-cols-2">{t.slip.map((x) => <li key={x} className="flex gap-3"><Check className="mt-0.5 size-5 shrink-0 text-brand" />{x}</li>)}</ul><p className="mt-5 font-semibold">{t.slipB}</p></section></div></>;
}
