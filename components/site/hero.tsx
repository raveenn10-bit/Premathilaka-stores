"use client";
import useEmbla from "embla-carousel-react";
import { ArrowLeft, ArrowRight, Pause, Play } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui";
import { cn } from "@/lib/cn";
import { mediaUrl } from "@/lib/identity";
import type { Text } from "@/lib/site-text";
import { useShop } from "./cart";

export interface Slide { id: string; tone: "light" | "cream" | "dark"; title: string; body: string | null; cta: string | null; link: string | null; image: string | null; mobile: string | null }
const TONE = { light: "bg-[#eef3e2] text-deep", cream: "bg-[#f0e4d6] text-deep", dark: "bg-deep text-white" };
const SHADE = { light: "from-[#f3f7ea]/90", cream: "from-[#f5eadd]/90", dark: "from-deep/90" };
export function Hero({ slides, t }: { slides: Slide[]; t: Text }) {
  const [ref, embla] = useEmbla({ loop: true, duration: 32 }), [n, setN] = useState(0), [play, setPlay] = useState(false), hold = useRef(false), { lang } = useShop(), box = useRef<HTMLElement>(null), many = slides.length > 1;
  useEffect(() => { setPlay(many && !matchMedia("(prefers-reduced-motion: reduce)").matches); }, [many]);
  const enter = useCallback(async (i: number) => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const { gsap } = await import("gsap"), s = box.current?.querySelector(`[data-slide="${i}"]`); if (!s) return;
    gsap.fromTo(s.querySelectorAll("[data-line]"), { yPercent: 105 }, { yPercent: 0, duration: 0.8, stagger: 0.07, ease: "power4.out", overwrite: true });
    gsap.fromTo(s.querySelectorAll("[data-after]"), { y: 18, opacity: 0 }, { y: 0, opacity: 1, duration: 0.6, delay: 0.25, stagger: 0.09, ease: "power2.out", overwrite: true });
    gsap.fromTo(s.querySelectorAll("img"), { scale: 1.06 }, { scale: 1, duration: 1.6, ease: "power2.out", overwrite: true });
  }, []);
  useEffect(() => { if (!embla) return; const f = () => { const i = embla.selectedScrollSnap(); setN(i); void enter(i); }; embla.on("select", f); return () => { embla.off("select", f); }; }, [embla, enter]);
  useEffect(() => { if (!embla || !play) return; const x = setInterval(() => { if (!document.hidden && !hold.current) embla.scrollNext(); }, 6500); return () => clearInterval(x); }, [embla, play, n]);
  const btn = "grid size-11 place-items-center rounded-full bg-white text-deep shadow-sm transition hover:bg-turmeric";
  return <section ref={box} aria-roledescription="carousel" aria-label="Premathilaka Stores" className="relative" onPointerEnter={() => { hold.current = true; }} onPointerLeave={() => { hold.current = false; }} onFocusCapture={() => { hold.current = true; }} onBlurCapture={() => { hold.current = false; }}>
    <div ref={ref} className="overflow-hidden"><div className="flex touch-pan-y">{slides.map((s, i) => { const H = i === 0 ? "h1" : "h2"; return <div key={s.id} data-slide={i} role="group" aria-roledescription="slide" aria-label={`${i + 1} / ${slides.length}`} inert={i !== n} className={cn("relative isolate flex min-w-0 shrink-0 grow-0 basis-full flex-col lg:min-h-[clamp(440px,35vw,660px)] lg:justify-center", TONE[s.tone])}>
      {s.image && <div className="relative aspect-[4/3] overflow-hidden sm:aspect-[16/9] lg:absolute lg:inset-0 lg:-z-10 lg:aspect-auto"><picture>{s.mobile && <source media="(max-width: 639px)" srcSet={mediaUrl(s.mobile)} />}<img src={mediaUrl(s.image)} alt="" draggable={false} loading={i ? "lazy" : "eager"} fetchPriority={i ? "low" : "high"} className="size-full object-cover object-right" /></picture><div className={cn("absolute inset-0 hidden bg-gradient-to-r from-0% to-transparent to-45% lg:block", SHADE[s.tone])} /></div>}
      <div className="wrap flex-1 pb-20 pt-7 lg:flex-none lg:pb-20 lg:pt-10"><div className="max-w-[600px] lg:max-w-[46%]"><H className={cn("display font-extrabold", lang === "si" ? "text-[28px] sm:text-4xl xl:text-[42px]" : "text-[34px] sm:text-5xl lg:text-[46px] xl:text-[56px]")}>{s.title.split(/(?<=[.,]) /).map((l) => <span key={l} className="-mb-[.12em] block overflow-hidden pb-[.12em]"><span data-line className="block">{l}</span></span>)}</H>{s.body && <p data-after className={cn("mt-4 max-w-[440px] text-[17px] lg:text-xl", s.tone === "dark" ? "text-white/85" : "text-deep/80")}>{s.body}</p>}{s.link && <div data-after className="mt-6 lg:mt-8"><Button asChild size="lg" variant={s.tone === "dark" ? "accent" : "primary"} className="px-8"><Link href={s.link}>{s.cta || t.shop}</Link></Button></div>}</div></div>
    </div>; })}</div></div>
    {many && <div className="pointer-events-none absolute inset-x-0 bottom-3 lg:bottom-6"><div className="wrap flex items-center gap-2 [&>*]:pointer-events-auto"><div className="mr-auto flex rounded-full bg-white px-1 shadow-sm">{slides.map((s, i) => <button key={s.id} type="button" aria-label={`${i + 1}: ${s.title}`} aria-current={i === n} onClick={() => embla?.scrollTo(i)} className="grid h-11 w-7 place-items-center"><span className={cn("h-2 w-2 rounded-full transition-[scale,background-color]", i === n ? "scale-125 bg-brand" : "bg-deep/25")} /></button>)}</div>
      <button type="button" className={btn} aria-label={play ? t.pause : t.play} onClick={() => setPlay(!play)}>{play ? <Pause className="size-4" /> : <Play className="size-4" />}</button><button type="button" className={cn(btn, "max-sm:hidden")} aria-label={t.prevS} onClick={() => embla?.scrollPrev()}><ArrowLeft className="size-5" /></button><button type="button" className={cn(btn, "max-sm:hidden")} aria-label={t.nextS} onClick={() => embla?.scrollNext()}><ArrowRight className="size-5" /></button></div></div>}
  </section>;
}
