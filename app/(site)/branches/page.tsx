import type { Metadata } from "next";
import { PageHead, Places } from "@/components/site/parts";
import { site } from "@/lib/server/site";
export const metadata: Metadata = { title: "Branches", alternates: { canonical: "/branches" } };
export default async function Branches() { const { t } = await site(); return <><PageHead title={t.branches}>{t.visitBody}</PageHead><div className="wrap mt-12"><Places /></div></>; }
