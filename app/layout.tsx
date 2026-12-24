import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { Pwa } from "@/components/app/pwa";
import "./globals.css";

export const metadata: Metadata = { openGraph: { siteName: "Premathilaka Stores", type: "website", images: [{ url: "/images/shop/og-grocery.jpg", width: 1200, height: 630, alt: "Premathilaka Stores, Hanwella" }] }, twitter: { card: "summary_large_image" }, title: { default: "Premathilaka Stores, Hanwella", template: "%s | Premathilaka Stores" }, description: "Groceries, bakery, dairy and household goods in Hanwella, Sri Lanka. Order on WhatsApp.", applicationName: "Premathilaka Stores", icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" }, manifest: "/manifest.webmanifest" };
export const viewport: Viewport = { themeColor: "#092d20", width: "device-width", initialScale: 1, viewportFit: "cover" };
// During a deploy a browser can ask for a new file a moment too early and then remember the "not found". This fetches those files again, past the cache, and reloads once.
const HEAL = `(function(){var on;function heal(){var k="ps-heal",t=0;try{t=+sessionStorage.getItem(k)||0;}catch(e){}if(on||Date.now()-t<20000)return;on=1;try{sessionStorage.setItem(k,Date.now());}catch(e){}var u={};document.querySelectorAll("script[src],link[href]").forEach(function(e){u[e.src||e.href]=1});performance.getEntriesByType("resource").forEach(function(e){u[e.name]=1});Promise.all(Object.keys(u).filter(function(x){return x.indexOf(location.origin+"/_next/static/")===0}).map(function(x){return fetch(x,{cache:"reload"}).catch(function(){})})).then(function(){location.reload()})}window.__heal=heal;addEventListener("error",function(e){var t=e.target;if(t&&t!==window&&/_next\\/static/.test(t.src||t.href||""))heal()},true);addEventListener("vite:preloadError",heal);addEventListener("unhandledrejection",function(e){if(/dynamically imported|module script|Importing a module/i.test(String(e.reason)))heal()})})()`;
export default async function Root({ children }: { children: ReactNode }) {
  const lang = (await cookies()).get("lang")?.value === "si" ? "si" : "en";
  return <html lang={lang} suppressHydrationWarning><body><script dangerouslySetInnerHTML={{ __html: HEAL }} />{children}<Pwa /></body></html>;
}
