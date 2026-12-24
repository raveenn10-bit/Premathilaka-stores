import type { Metadata } from "next";
import { Account } from "@/components/site/account";
import { MemberCard, PageHead } from "@/components/site/parts";
import { member, site } from "@/lib/server/site";
export const metadata: Metadata = { title: "My account", robots: { index: false } };
export default async function Page() { const [{ t, name }, me] = await Promise.all([site(), member()]); return <><PageHead title={t.account} /><Account t={t} card={<MemberCard name={name} me={me} t={t} big />} /></>; }
