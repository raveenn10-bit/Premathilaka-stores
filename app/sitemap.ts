import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { all } from "@/lib/server/db";
export const dynamic = "force-dynamic";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = `https://${(await headers()).get("host")}`, p = await all("SELECT slug,updated_at FROM products WHERE show_on_web=1 AND is_active=1 AND status='approved' LIMIT 5000");
  const c = await all("SELECT slug FROM categories WHERE is_active=1");
  return [...["", "/products", "/offers", "/loyalty", "/services", "/branches", "/about", "/contact"].map((u) => ({ url: base + u })), ...c.map((x) => ({ url: `${base}/products?category=${x.slug}` })), ...p.map((x) => ({ url: `${base}/products/${x.slug}`, lastModified: x.updated_at }))];
}
