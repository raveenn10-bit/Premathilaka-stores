import type { MetadataRoute } from "next";
import { headers } from "next/headers";
export const dynamic = "force-dynamic";
export default async function robots(): Promise<MetadataRoute.Robots> { return { rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/pos", "/login", "/setup", "/api/", "/account", "/wishlist", "/checkout", "/r/"] }, sitemap: `https://${(await headers()).get("host")}/sitemap.xml` }; }
