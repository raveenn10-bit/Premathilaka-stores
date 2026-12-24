"use client";
import { Menu, UserRound, X } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";
import type { Lang, Text } from "@/lib/site-text";
import { ListButton, useList } from "./cart";

export function Header({ t, lang, name, logo }: { t: Text; lang: Lang; name: string; logo: string | null }) {
  const path = usePathname(), router = useRouter(), [open, setOpen] = useState(false), { ordering } = useList();
  useEffect(() => setOpen(false), [path]);
  const links = [["/products", t.products], ["/offers", t.offers], ["/loyalty", t.loyalty], ["/services", t.services], ["/branches", t.branches], ["/contact", t.contact]];
  const setLang = () => { document.cookie = `lang=${lang === "en" ? "si" : "en"}; path=/; max-age=31536000; samesite=lax`; router.refresh(); };
  return <header className="sticky top-0 z-40 bg-[#1b4332] text-white"><a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded focus:bg-white focus:px-4 focus:py-2 focus:text-black">{t.skip}</a>
    <div className="wrap flex h-[68px] items-center gap-3">
      <Link href="/" className="mr-auto flex min-w-0 items-center gap-2.5">{logo && <img src={logo} alt="" className="size-10 rounded bg-white object-contain" />}<span className="display text-[19px] sm:text-[27px]">{name}</span></Link>
      <nav aria-label={t.menu} className="hidden items-center lg:flex">{links.map(([h, l]) => <Link key={h} href={h} aria-current={path.startsWith(h) ? "page" : undefined} className="relative px-3 py-3 text-[15px] font-semibold text-white/85 hover:text-white">{l}{path.startsWith(h) && <motion.span layoutId="nav" className="absolute inset-x-3 bottom-1.5 h-[3px] rounded bg-turmeric" />}</Link>)}</nav>
      <button type="button" onClick={setLang} lang={lang === "en" ? "si" : "en"} className="min-h-11 rounded-lg px-2.5 text-[15px] font-semibold hover:bg-white/10">{lang === "en" ? "සිංහල" : "English"}</button>
      <Link href="/account" aria-label={t.account} className="hidden size-11 place-items-center rounded-lg hover:bg-white/10 sm:grid"><UserRound className="size-5" /></Link>
      {ordering && <ListButton />}
      <button type="button" className="grid size-11 place-items-center rounded-lg hover:bg-white/10 lg:hidden" aria-expanded={open} aria-label={open ? t.close : t.menu} onClick={() => setOpen(!open)}>{open ? <X /> : <Menu />}</button>
    </div>
    {open && <nav aria-label={t.menu} className="absolute inset-x-0 top-full max-h-[calc(100dvh-68px)] overflow-y-auto border-t border-white/15 bg-[#1b4332] shadow-xl lg:hidden"><ul className="wrap py-2">{[["/", t.home], ...links, ["/about", t.about], ["/account", t.account]].map(([h, l], i) => <motion.li key={h} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.025 }}><Link href={h} className={cn("block border-b border-white/10 py-3.5 text-lg font-semibold", path === h && "text-turmeric")}>{l}</Link></motion.li>)}</ul></nav>}
  </header>;
}
