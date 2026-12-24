import type { Metadata } from "next";
import { Checkout } from "@/components/site/checkout";
import { PageHead } from "@/components/site/parts";
import { loyaltyRule } from "@/lib/server/routes/loyalty";
import { shopBranches } from "@/lib/server/routes/public";
import { member, site } from "@/lib/server/site";
export const metadata: Metadata = { title: "Checkout", robots: { index: false } };
export default async function Page() {
  const [{ t, name, website: w, pick }, branches, me, rule] = await Promise.all([site(), shopBranches(), member(), loyaltyRule()]);
  return <><PageHead title={t.checkout} /><div className="wrap mt-8"><Checkout shop={name} branches={branches.map(({ id, name: n }) => ({ id, name: n }))} pickup={w.pickup_enabled ?? true} delivery={w.delivery_enabled ?? false} deliveryNote={pick(w.delivery_note ?? null, w.delivery_note_si ?? null)} me={me} redeem={!!(rule.approved && rule.redeem_cents_per_point)} /></div></>;
}
