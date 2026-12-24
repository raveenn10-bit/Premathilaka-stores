"use client";
import { ArrowRight, ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { heroSet, mediaUrl } from "@/lib/identity";
import type { Text } from "@/lib/site-text";
import { useShop } from "./cart";

export interface StageSlide { id: string; tone: "light" | "cream" | "dark"; title: string; body: string | null; cta: string | null; link: string | null; image: string; mobile: string | null }
const TONE = { light: { bg: "bg-[#e6ecd6]", ink: "text-deep", wash: "from-[#eef2dd] via-[#eef2dd]/75" }, cream: { bg: "bg-[#f7e6cd]", ink: "text-deep", wash: "from-[#f9ead4] via-[#f9ead4]/75" }, dark: { bg: "bg-deep", ink: "text-white", wash: "from-deep via-deep/70" } };
/** Five photos with real words beside them. The slide that leaves stays underneath until the next one has faded in, so the space is never empty. */
export function Stage({ slides, t, name }: { slides: StageSlide[]; t: Text; name: string }) {
  const { lang } = useShop(), [n, setN] = useState(0), [was, setWas] = useState(-1), [play, setPlay] = useState(false), [reach, setReach] = useState(0), touch = useRef<[number, number]>([0, 0]), len = slides.length, dark = slides[n]?.tone === "dark";
  useEffect(() => { if (!matchMedia("(prefers-reduced-motion: reduce)").matches) setPlay(true); const x = setTimeout(() => setReach((r) => Math.max(r, 1)), 2500); return () => clearTimeout(x); }, []);
  const go = (i: number) => { const k = (i + len) % len; if (k === n) return; setReach((r) => Math.max(r, k + 1)); setWas(n); setN(k); };
  const s = (i: number) => (i === n ? "on" : i === was ? "off" : "wait"), round = cn("grid size-11 shrink-0 place-items-center rounded-full transition-colors", dark ? "hover:bg-white/15" : "hover:bg-deep/10");
  return <section aria-roledescription="carousel" aria-label={name} data-hero onKeyDown={(e) => { if (e.key === "ArrowRight") go(n + 1); else if (e.key === "ArrowLeft") go(n - 1); }} onTouchStart={(e) => { touch.current = [e.touches[0].clientX, e.touches[0].clientY]; }} onTouchEnd={(e) => { const x = e.changedTouches[0].clientX - touch.current[0], y = e.changedTouches[0].clientY - touch.current[1]; if (Math.abs(x) > 45 && Math.abs(x) > Math.abs(y)) go(n + (x < 0 ? 1 : -1)); }}
    className={cn("relative isolate overflow-hidden transition-colors duration-500", TONE[slides[n].tone].bg, TONE[slides[n].tone].ink)}>
    <div className="relative aspect-[6/5] overflow-hidden md:absolute md:inset-0 md:-z-10 md:aspect-auto"><div data-hero-photo className="absolute inset-0">{slides.map((x, i) => i <= Math.max(reach, n) && <picture key={x.id} data-s={s(i)} className="hs-photo absolute inset-0">{x.mobile && <source media="(max-width: 767px)" srcSet={mediaUrl(x.mobile)} width={720} height={900} />}<img src={mediaUrl(x.image)} srcSet={heroSet(x.image)} sizes="100vw" width={1920} height={640} alt="" draggable={false} fetchPriority={i ? "low" : "high"} className="size-full object-cover object-[50%_72%] md:object-right" /></picture>)}</div>
      {slides.map((x, i) => <span key={x.id} aria-hidden="true" data-s={s(i)} className={cn("hs-wash absolute inset-y-0 left-0 hidden w-[62%] bg-gradient-to-r to-transparent md:block", TONE[x.tone].wash)} />)}</div>
    <div className="wrap flex flex-col justify-center md:h-[clamp(380px,34vw,520px)]">
      <div className="grid pt-5 md:max-w-[46%] md:pt-0">{slides.map((x, i) => { const H = i ? "h2" : "h1"; return <div key={x.id} data-s={s(i)} inert={i !== n} className={cn("hs-text [grid-area:1/1] md:self-center", x.tone === "dark" ? "text-white" : "text-deep")}>
        <H className={cn("display text-balance font-extrabold", lang === "si" ? "text-[25px] lg:text-[36px] xl:text-[42px]" : "text-[30px] lg:text-[44px] xl:text-[54px]")}>{x.title}</H>{x.body && <p className="mt-2 max-w-md text-[16px] opacity-85 lg:mt-4 lg:text-[19px]">{x.body}</p>}
        <Link href={x.link || "/products"} className="group mt-4 inline-flex min-h-12 items-center gap-2 rounded-full bg-turmeric px-6 font-bold text-turmeric-ink transition-transform active:scale-[.97] lg:mt-7 lg:min-h-13 lg:px-7">{x.cta || t.shop}<ArrowRight className="size-5 transition-transform duration-300 group-hover:translate-x-1" /></Link></div>; })}</div>
      {len > 1 && <div className="-ml-3 flex items-center py-2 md:absolute md:bottom-3 md:py-0"><button type="button" aria-label={t.prevS} onClick={() => go(n - 1)} className={round}><ChevronLeft className="size-5" /></button>
        {slides.map((x, i) => <button key={x.id} type="button" aria-label={`${i + 1}: ${x.title}`} aria-current={i === n} onClick={() => go(i)} className="grid h-11 min-w-8 place-items-center px-1"><span className={cn("block h-2 overflow-hidden rounded-full transition-[width] duration-300", i === n ? "w-9" : "w-2", dark ? "bg-white/45" : "bg-deep/30")}>{i === n && <span key={n} onAnimationEnd={() => play && go(n + 1)} className={cn("block h-full origin-left rounded-full", dark ? "bg-turmeric" : "bg-brand")} style={play ? { animation: "fill 6.5s linear both" } : undefined} />}</span></button>)}
        <button type="button" aria-label={t.nextS} onClick={() => go(n + 1)} className={round}><ChevronRight className="size-5" /></button><button type="button" aria-label={play ? t.pause : t.play} onClick={() => setPlay(!play)} className={round}>{play ? <Pause className="size-4" /> : <Play className="size-4" />}</button></div>}
    </div>
  </section>;
}
