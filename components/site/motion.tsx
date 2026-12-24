"use client";
import { usePathname } from "next/navigation";
import { useEffect, useRef, type ReactNode } from "react";
/** Entrances for [data-reveal] and the children of [data-stagger]. Only what is still below the fold is hidden first, so nothing on screen flickers and everything shows without JavaScript. */
export function Motion({ children }: { children: ReactNode }) {
  const path = usePathname(), root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const show = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { const t = e.target as HTMLElement; show.unobserve(t); t.classList.add("rv-in"); requestAnimationFrame(() => t.classList.remove("rv")); setTimeout(() => t.classList.remove("rv-in"), 1300); } }, { rootMargin: "0px 0px -6% 0px" });
    const all = [...root.current!.querySelectorAll<HTMLElement>("[data-reveal]"), ...[...root.current!.querySelectorAll("[data-stagger]")].flatMap((p) => [...p.children].slice(0, 8).map((c, i) => { (c as HTMLElement).style.setProperty("--i", String(i)); return c as HTMLElement; }))];
    for (const e of all) if (e.getBoundingClientRect().top > innerHeight) { e.classList.add("rv"); show.observe(e); }
    return () => { show.disconnect(); for (const e of all) e.classList.remove("rv", "rv-in"); };
  }, [path]);
  return <div ref={root} className="site">{children}</div>;
}
export const PageIn = ({ children }: { children: ReactNode }) => <div key={usePathname()} className="page-in">{children}</div>;
