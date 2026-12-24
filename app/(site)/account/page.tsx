import type { Metadata } from "next";
import { Account } from "@/components/site/account";
import { PageHead } from "@/components/site/parts";
import { site } from "@/lib/server/site";
export const metadata: Metadata = { title: "My account", robots: { index: false } };
export default async function Page() { const { t } = await site(); return <><PageHead title={t.account} /><Account t={t} /></>; }
