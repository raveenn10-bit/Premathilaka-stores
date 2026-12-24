import type { Metadata } from "next";
import { PageHead } from "@/components/site/parts";
import { shopBillers } from "@/lib/server/routes/public";
import { site } from "@/lib/server/site";
export const metadata: Metadata = { title: "Bill payments and reload" };
const NAMES: Record<string, [string, string]> = { reload: ["Mobile reload", "රීලෝඩ්"], electricity: ["Electricity", "විදුලිය"], water: ["Water", "ජලය"], telecom: ["Internet and telephone", "අන්තර්ජාල සහ දුරකථන"], television: ["Television", "රූපවාහිනී"], other: ["Other", "වෙනත්"] };
export default async function Services() {
  const [{ t, pick }, list] = await Promise.all([site(), shopBillers()]);
  const groups = Object.keys(NAMES).map((k) => ({ k, items: list.filter((b) => b.category === k) })).filter((g) => g.items.length);
  return <><PageHead title={t.serviceTitle}>{t.serviceBody}</PageHead><div className="wrap mt-12">{groups.length ? <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-3">{groups.map((g) => <section key={g.k}><h2 className="display border-b-[6px] border-[#1b4332] pb-2 text-2xl">{pick(...NAMES[g.k])}</h2><ul>{g.items.map((b) => <li key={b.name} className="border-b border-line py-3 text-lg">{b.name}</li>)}</ul></section>)}</div> : <p className="border-l-[6px] border-turmeric pl-6 text-2xl font-semibold">{t.serviceAsk}</p>}</div></>;
}
