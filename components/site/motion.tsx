"use client";
import { MotionConfig } from "motion/react";
import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";

/** Scroll entrances for [data-reveal] and [data-stagger], and parallax for [data-drift]. Only items still below the fold are hidden first, so nothing on screen flickers, and without JavaScript everything is simply visible. */
export function Motion({ children }: { children: ReactNode }) {
  const path = usePathname(), root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let stop = () => {}, live = true;
    void Promise.all([import("gsap"), import("gsap/ScrollTrigger")]).then(([{ gsap }, { ScrollTrigger }]) => {
      if (!live || !root.current) return;
      gsap.registerPlugin(ScrollTrigger);
      const below = (e: Element) => e.getBoundingClientRect().top > innerHeight * 0.95;
      const c = gsap.context(() => {
        for (const e of gsap.utils.toArray<HTMLElement>("[data-reveal]").filter(below)) gsap.from(e, { y: 28, opacity: 0, duration: 0.7, ease: "power3.out", clearProps: "all", scrollTrigger: { trigger: e, start: "top 90%", once: true } });
        for (const e of gsap.utils.toArray<HTMLElement>("[data-stagger]").filter(below)) gsap.from([...e.children].slice(0, 8), { y: 22, opacity: 0, duration: 0.55, stagger: 0.05, ease: "power2.out", clearProps: "all", scrollTrigger: { trigger: e, start: "top 90%", once: true } });
        for (const e of gsap.utils.toArray<HTMLElement>("[data-drift]")) gsap.fromTo(e, { yPercent: -4, scale: 1.09 }, { yPercent: 4, scale: 1.09, ease: "none", scrollTrigger: { trigger: e.parentElement, start: "top bottom", end: "bottom top", scrub: true } });
      }, root);
      stop = () => c.revert();
    }).catch(() => {});
    return () => { live = false; stop(); };
  }, [path]);
  return <MotionConfig reducedMotion="user"><div ref={root} className="site">{children}</div></MotionConfig>;
}
export const PageIn = ({ children }: { children: ReactNode }) => <div key={usePathname()} className="page-in">{children}</div>;
