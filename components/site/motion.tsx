"use client";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, type ReactNode, type RefObject } from "react";

const PICK = "[data-reveal], main article, main h2.display, main [data-stagger] > *";
/** Entrances as the page scrolls. Only what is still below the fold is hidden first, so nothing on screen flickers and everything shows without JavaScript. */
function Watch({ root }: { root: RefObject<HTMLDivElement | null> }) {
  const path = usePathname(), q = useSearchParams().toString();
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const all: HTMLElement[] = [], wait = new Set<ReturnType<typeof setTimeout>>();
    const show = new IntersectionObserver((es) => { let n = 0; for (const e of es.filter((x) => x.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top || a.boundingClientRect.left - b.boundingClientRect.left)) { const t = e.target as HTMLElement; show.unobserve(t); t.style.setProperty("--i", String(Math.min(n++, 7))); t.classList.add("rv-in"); requestAnimationFrame(() => t.classList.remove("rv")); wait.add(setTimeout(() => t.classList.remove("rv-in", "rv-h"), 1700)); } }, { rootMargin: "0px 0px -7% 0px" });
    for (const e of root.current!.querySelectorAll<HTMLElement>(PICK)) {
      // A card inside something that already moves stays with it, and cards waiting off the side of a shelf are ready when it is swiped.
      const box = e.getBoundingClientRect(); if (e.parentElement?.closest(".rv") || box.top <= innerHeight || box.left >= innerWidth) continue;
      all.push(e); e.classList.add("rv"); if (e.tagName === "H2") e.classList.add("rv-h"); show.observe(e);
    }
    return () => { show.disconnect(); wait.forEach(clearTimeout); for (const e of all) e.classList.remove("rv", "rv-in", "rv-h"); };
  }, [path, q, root]);
  return null;
}
export function Motion({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  return <div ref={root} className="site"><div aria-hidden="true" className="read-bar" />{children}<Suspense><Watch root={root} /></Suspense></div>;
}
export const PageIn = ({ children }: { children: ReactNode }) => <div key={usePathname()} className="page-in">{children}</div>;
