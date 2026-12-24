import { cookies, headers } from "next/headers";
import { cache } from "react";
import { text, type Lang } from "../site-text";
import { sessionCustomer } from "./auth";
import { first, setting } from "./db";

export interface Business { name: string; name_si: string | null; address: string | null; phone: string | null; whatsapp: string | null; facebook: string | null; logo_key: string | null }
export interface Website { about: string; about_si: string; ordering_enabled: boolean; pickup_enabled?: boolean; delivery_enabled?: boolean; showcase_enabled?: boolean; delivery_note?: string; delivery_note_si?: string }
export const site = cache(async () => {
  const jar = await cookies(), lang: Lang = jar.get("lang")?.value === "si" ? "si" : "en";
  const [business, website] = await Promise.all([setting<Business>("business"), setting<Website>("website")]);
  return { lang, t: text[lang], business, website, branch: (jar.get("shop")?.value ?? "").slice(0, 64), name: (lang === "si" && business.name_si) || business.name, pick: (en: string | null, si: string | null) => (lang === "si" ? si || en : en) };
});
/** Name and balance for the header; null for visitors. */
export const member = cache(async () => {
  const c = await sessionCustomer(await headers());
  return c && { name: c.name as string, no: c.customer_no as string, points: (await first<{ p: number }>("SELECT points_balance p FROM customers WHERE id=?", c.id))?.p ?? 0 };
});
export const telText = (p: string) => p.replace(/^\+94(\d{2})(\d{3})(\d{4})$/, "0$1 $2 $3");
export const waLink = (p: string, msg?: string) => `https://wa.me/${p.replace(/\D/g, "")}${msg ? `?text=${encodeURIComponent(msg)}` : ""}`;
