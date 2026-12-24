import { cookies } from "next/headers";
import { text, type Lang } from "../site-text";
import { setting } from "./db";

export interface Business { name: string; name_si: string | null; address: string | null; phone: string | null; whatsapp: string | null; facebook: string | null; logo_key: string | null }
export async function site() {
  const lang: Lang = (await cookies()).get("lang")?.value === "si" ? "si" : "en";
  const [business, website] = await Promise.all([setting<Business>("business"), setting<{ about: string; about_si: string; ordering_enabled: boolean }>("website")]);
  return { lang, t: text[lang], business, website, name: (lang === "si" && business.name_si) || business.name, pick: (en: string | null, si: string | null) => (lang === "si" ? si || en : en) };
}
export const telText = (p: string) => p.replace(/^\+94(\d{2})(\d{3})(\d{4})$/, "0$1 $2 $3");
export const waLink = (p: string, msg?: string) => `https://wa.me/${p.replace(/\D/g, "")}${msg ? `?text=${encodeURIComponent(msg)}` : ""}`;
