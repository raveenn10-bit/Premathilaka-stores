"use client";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useRef, type ReactNode, type RefObject } from "react";

const PICK = "[data-reveal], main article, main h2.display, main [data-stagger] > *";
/** Movement as the page scrolls. GSAP loads after the page is usable. Things still below the fold start lower and paler, never invisible,
 *  so a page is complete without JavaScript, when the file fails to load, and for anyone who asks for less motion. */
function Watch({ root }: { root: RefObject<HTMLDivElement | null> }) {
  const path = usePathname(), q = useSearchParams().toString();
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let off = () => {}, gone = false;
    const start = async () => {
      const [{ gsap }, { ScrollTrigger }] = await Promise.all([import("gsap"), import("gsap/ScrollTrigger")]).catch(() => [{}, {}] as never);
      const box = root.current; if (gone || !gsap || !box) return;
      gsap.registerPlugin(ScrollTrigger);
      const ctx = gsap.context(() => {
        const items: HTMLElement[] = [];
        for (const e of box.querySelectorAll<HTMLElement>(PICK)) {
          // A card inside something that already moves stays with it, and cards waiting off the side of a shelf are ready when it is swiped.
          const r = e.getBoundingClientRect(); if (r.top <= innerHeight || r.left >= innerWidth || items.some((x) => x.contains(e))) continue; items.push(e);
        }
        gsap.set(items, { opacity: 0.3, y: (_, e: HTMLElement) => (e.tagName === "H2" ? 0 : 34), x: (_, e: HTMLElement) => (e.tagName === "H2" ? -26 : 0) });
        ScrollTrigger.batch(items, { start: "top 97%", once: true, interval: 0.05, onEnter: (els) => gsap.to(els, { opacity: 1, x: 0, y: 0, duration: 0.5, ease: "power3.out", stagger: 0.05, overwrite: true, clearProps: "opacity,transform" }) });
        const photo = box.querySelector("[data-hero-photo]");
        if (photo && matchMedia("(min-width: 768px)").matches) gsap.to(photo, { yPercent: 7, scale: 1.06, ease: "none", scrollTrigger: { trigger: "[data-hero]", start: "top top", end: "bottom top", scrub: 0.4 } });
        box.querySelectorAll<HTMLElement>("[data-drift]").forEach((e) => gsap.fromTo(e, { yPercent: -3, scale: 1.08 }, { yPercent: 3, ease: "none", scrollTrigger: { trigger: e.parentElement, start: "top bottom", end: "bottom top", scrub: 0.4 } }));
      }, box);
      // Shelves arrive after the first paint and push the page down; the start points move with them.
      let wait: ReturnType<typeof setTimeout>; const size = new ResizeObserver(() => { clearTimeout(wait); wait = setTimeout(() => ScrollTrigger.refresh(), 120); }); size.observe(box);
      off = () => { clearTimeout(wait); size.disconnect(); ctx.revert(); };
    };
    const idle = "requestIdleCallback" in window ? requestIdleCallback(() => void start(), { timeout: 1200 }) : (setTimeout(() => void start(), 300) as unknown as number);
    return () => { gone = true; if ("cancelIdleCallback" in window) cancelIdleCallback(idle); else clearTimeout(idle); off(); };
  }, [path, q, root]);
  return null;
}
export function Motion({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  return <div ref={root} className="site"><div aria-hidden="true" className="read-bar" />{children}<Suspense><Watch root={root} /></Suspense></div>;
}
export const PageIn = ({ children }: { children: ReactNode }) => <div key={usePathname()} className="page-in">{children}</div>;
