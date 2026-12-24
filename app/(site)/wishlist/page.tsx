import type { Metadata } from "next";
import { PageHead } from "@/components/site/parts";
import { Wishlist } from "@/components/site/wishlist";
import { site } from "@/lib/server/site";
export const metadata: Metadata = { title: "Wishlist", robots: { index: false } };
export default async function Page() { const { t } = await site(); return <><PageHead title={t.wishlist} /><div className="wrap mt-8"><Wishlist /></div></>; }
