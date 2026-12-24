"use client";
import { AnimatePresence, motion, MotionConfig, useReducedMotion } from "motion/react";
import { useEffect, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export const Motion = ({ children }: { children: ReactNode }) => <MotionConfig reducedMotion="user">{children}</MotionConfig>;
/** Content is visible without JavaScript; the reveal only plays for items still below the fold. */
export function Reveal({ children, className, delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  return <motion.div className={className} initial={false} whileInView={{ y: [18, 0], opacity: [0.35, 1] }} viewport={{ once: true, margin: "0px 0px -8% 0px" }} transition={{ duration: 0.5, delay, ease: [0.2, 0.7, 0.2, 1] }}>{children}</motion.div>;
}
export function Slides({ slides }: { slides: ReactNode[] }) {
  const [n, setN] = useState(0), still = useReducedMotion(), [paused, setPaused] = useState(false);
  useEffect(() => { if (slides.length < 2 || still || paused) return; const t = setInterval(() => setN((x) => (x + 1) % slides.length), 6500); return () => clearInterval(t); }, [slides.length, still, paused]);
  return <div className="relative" onPointerEnter={() => setPaused(true)} onPointerLeave={() => setPaused(false)} onFocusCapture={() => setPaused(true)}>
    <AnimatePresence mode="popLayout" initial={false}><motion.div key={n} initial={{ opacity: 0, scale: 1.02 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.6 }}>{slides[n]}</motion.div></AnimatePresence>
    {slides.length > 1 && <div className="absolute inset-x-0 bottom-3 z-10 flex justify-center">{slides.map((_, i) => <button key={i} type="button" aria-label={`Slide ${i + 1}`} aria-current={i === n} onClick={() => { setN(i); setPaused(true); }} className="grid size-11 place-items-center"><span className={cn("h-1.5 rounded-full transition-all", i === n ? "w-7 bg-turmeric" : "w-3 bg-white/70")} /></button>)}</div>}
  </div>;
}
/** Only the photograph changes; the words stay still so they can be read. */
export function HeroPhotos({ n }: { n: number }) {
  const [i, setI] = useState(0), [near, setNear] = useState(false), still = useReducedMotion();
  useEffect(() => { const a = setTimeout(() => setNear(true), 2500); if (still) return () => clearTimeout(a); const t = setInterval(() => { if (!document.hidden) setI((x) => (x + 1) % n); }, 6000); return () => { clearTimeout(a); clearInterval(t); }; }, [n, still]);
  return <div className="absolute inset-0" aria-hidden="true">{Array.from({ length: n }, (_, k) => (k === 0 || (near && !still)) && <img key={k} src={`/images/hero-${k + 1}.webp`} srcSet={`/images/hero-${k + 1}-sm.webp 1280w, /images/hero-${k + 1}.webp 1920w`} sizes="(min-width:1024px) 100vw, 170vw" alt="" fetchPriority={k === 0 ? "high" : "low"} className={cn("absolute inset-0 size-full object-cover object-right transition-[opacity,scale] duration-[1400ms] ease-out", k === i ? "scale-100 opacity-100" : "scale-[1.03] opacity-0")} />)}</div>;
}
