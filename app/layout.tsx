import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { Pwa } from "@/components/app/pwa";
import "./globals.css";

export const metadata: Metadata = { openGraph: { siteName: "Premathilaka Stores", type: "website", images: ["/og.png"] }, twitter: { card: "summary_large_image" }, title: { default: "Premathilaka Stores, Hanwella", template: "%s | Premathilaka Stores" }, description: "Groceries, bakery, dairy and household goods in Hanwella, Sri Lanka. Order on WhatsApp.", applicationName: "Premathilaka Stores", icons: { icon: "/icons/icon-192.png", apple: "/icons/apple-touch-icon.png" }, manifest: "/manifest.webmanifest" };
export const viewport: Viewport = { themeColor: "#06281a", width: "device-width", initialScale: 1, viewportFit: "cover" };
export default async function Root({ children }: { children: ReactNode }) {
  const lang = (await cookies()).get("lang")?.value === "si" ? "si" : "en";
  return <html lang={lang} suppressHydrationWarning><body>{children}<Pwa /></body></html>;
}
