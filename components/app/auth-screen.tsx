"use client";
import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/cn";

type Four = [number, number, number, number];
/** Heights of each band's upper edge at four points from left to right, as a share of the space above the heading. Two arrangements: signing in, and the PIN. */
const SHAPES: Record<"login" | "pin", Four[]> = {
  login: [[0.46, 0.54, 0.22, -0.14], [0.5, 0.62, 0.36, 0.06], [0.52, 0.72, 0.48, 0.26], [0.55, 0.84, 0.6, 0.44], [0.59, 0.97, 0.72, 0.6], [0.64, 1.16, 0.8, 0.78]],
  pin: [[-0.9, -1.2, -0.65, -0.06], [-0.8, -1.1, -0.5, 0.16], [-0.68, -1, -0.38, 0.38], [-0.54, -0.85, -0.22, 0.6], [-0.42, -0.72, -0.06, 0.8], [-0.3, -0.6, 0.1, 1]],
};
const BANDS: [string, string][] = [["#08301f", "#0c4a2b"], ["#0b5a33", "#17793f"], ["#2f9440", "#86c440"], ["#f2a30c", "#ffd35c"], ["#ffdf8a", "#fff3cf"], ["#06251a", "#0b4a2c"]];
const FLOOD = ["#ffb914", "#0b5a33", "#0d1511"];
const clamp = (n: number) => Math.min(1, Math.max(0, n)), glide = (n: number) => 1 - (1 - clamp(n)) ** 4, swing = (n: number) => { const p = clamp(n); return p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2; };
const f = (n: number) => n.toFixed(1);
const below = (y: number[], w: number, h: number) => `M0 ${f(y[0])}C${f(w * 0.33)} ${f(y[1])} ${f(w * 0.66)} ${f(y[2])} ${f(w)} ${f(y[3])}V${f(h + 9)}H0Z`;
const rightOf = (x: number[], w: number, h: number) => `M${f(x[0])} 0C${f(x[1])} ${f(h * 0.33)} ${f(x[2])} ${f(h * 0.66)} ${f(x[3])} ${f(h)}H${f(w + 9)}V0Z`;

/**
 * The sign-in and PIN background. One loop draws everything: the bands sweep in from the lower left, then drift; the panel rises with two coloured rims;
 * a change of scene bends the bands into their other arrangement; leaving floods the screen in the colour of the next page.
 */
function useWaves(scene: "login" | "pin", leaving: boolean, quick: boolean) {
  const root = useRef<HTMLElement>(null), now = useRef({ scene, leaving });
  useEffect(() => { now.current = { scene, leaving }; }, [scene, leaving]);
  useLayoutEffect(() => {
    const el = root.current; if (!el) return;
    const all = <T extends Element>(s: string) => [...el.querySelectorAll<T>(s)], bands = all<SVGPathElement>("[data-band]"), tints = all<SVGElement>("[data-tint]"), rims = all<SVGPathElement>("[data-rim]"), flood = all<SVGPathElement>("[data-flood]");
    const still = matchMedia("(prefers-reduced-motion: reduce)"), logo = el.querySelector<HTMLElement>("[data-logo]")!, svgs = all<SVGSVGElement>("svg[data-wave]");
    let W = 0, H = 0, top = 0, left = 0, wide = false, space = 0, raf = 0, t0 = 0, turn = -1e9, out = 0, from = SHAPES[now.current.scene], shape = now.current.scene;
    const size = () => {
      const r = el.getBoundingClientRect(), s = el.querySelector("[data-sheet]")!.getBoundingClientRect(), h = el.querySelector("[data-head]")!.getBoundingClientRect();
      W = r.width; H = r.height; wide = W >= 1024; top = s.top - r.top; left = s.left - r.left; space = Math.max(130, h.top - r.top);
      for (const x of svgs) x.setAttribute("viewBox", `0 0 ${Math.round(W)} ${Math.round(H)}`);
    };
    const draw = (t: number) => {
      const flat = still.matches, s = flat ? 99 : (t - t0) / 1000 + (quick ? 0.4 : 0), { scene: want, leaving: go } = now.current;
      if (want !== shape) { from = SHAPES[shape]; shape = want; turn = t; }
      const bw = wide ? left * 1.12 : W;
      bands.forEach((p, i) => {
        const y = SHAPES[shape][i].map((v, k) => {
          const bend = flat ? 1 : swing((t - turn) / 900 - k * 0.05), rest = (from[i][k] + (v - from[i][k]) * bend) * space;
          const rise = glide((s - 0.45 - i * 0.075 - k * 0.1) / 0.95), drift = flat ? 0 : Math.sin(s * 0.55 + i * 0.55 + k * 1.3) * (6 + space * 0.028) * rise;
          return H * 1.12 + (rest - H * 1.12) * rise + drift;
        });
        p.setAttribute("d", below(y, bw, H) + (wide ? `M${f(bw - 1)} ${f(y[3])}H${f(W)}V${f(H)}H${f(bw - 1)}Z` : ""));
        if (!flat) tints[i].setAttribute("gradientTransform", `translate(${(Math.sin(s * 0.35 + i) * 0.16).toFixed(3)} 0)`);
      });
      const up = flat ? 1 : glide((s - 0.7) / 0.95), hump = Math.sin(Math.PI * up), sway = (k: number) => (flat ? 0 : Math.sin(s * 0.7 + k * 1.1) * 4 * up);
      rims.forEach((p, i) => {
        const lift = (2 - i) * (4 + 26 * (1 - up) + 14 * hump) * (i < 2 ? 1 : 0);
        if (wide) { const x = [54, 6, 74, 18].map((v, k) => left + v + (W - left + 90) * (1 - glide((s - 0.7 - k * 0.05) / 0.95)) + sway(k) - 40 - lift - hump * (k === 1 || k === 2 ? 46 : 0)); p.setAttribute("d", rightOf(x, W, H)); }
        else { const y = [30, 34, -12, 2].map((v, k) => top + v + (H - top + 90) * (1 - up) + sway(k) - lift - hump * (k === 1 || k === 2 ? 60 : 0)); p.setAttribute("d", below(y, W, H)); }
      });
      if (go && !out) out = t;
      if (!go) out = 0;
      flood.forEach((p, i) => p.setAttribute("d", out ? below([0, 1, 2, 3].map((k) => H * 1.15 - H * 1.3 * swing((t - out) / 400 - i * 0.1 - k * 0.07)), W, H) : ""));
    };
    const tick = (t: number) => { t0 ||= t; draw(t); raf = requestAnimationFrame(tick); };
    size(); draw(t0 = performance.now()); if (!still.matches) raf = requestAnimationFrame(tick);
    // With less motion the picture is drawn once, and again only when the size or the scene changes.
    const ro = new ResizeObserver(() => { size(); if (still.matches) draw(performance.now()); }); ro.observe(el); ro.observe(el.querySelector("[data-sheet]")!);
    if (!still.matches && !quick) {
      const r = logo.getBoundingClientRect(), x = innerWidth / 2 - (r.left + r.width / 2), y = innerHeight / 2 - (r.top + r.height / 2), mid = `translate(${x}px, ${y}px)`;
      logo.animate([{ opacity: 0, transform: `${mid} scale(1.15)`, offset: 0 }, { opacity: 1, transform: `${mid} scale(1.6)`, offset: 0.26, easing: "ease-out" }, { opacity: 1, transform: `${mid} scale(1.6)`, offset: 0.4, easing: "cubic-bezier(.7,0,.15,1)" }, { opacity: 1, transform: "none", offset: 1 }], { duration: 1350, easing: "ease-out", fill: "backwards" });
    }
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [quick]);
  return root;
}

export function AuthScreen({ scene, step, title, sub, mark, name = "Premathilaka Stores", leaving = false, quick = false, children }: { scene: "login" | "pin"; step: string; title: string; sub?: string; mark?: string; name?: string; leaving?: boolean; quick?: boolean; children: ReactNode }) {
  const root = useWaves(scene, leaving, quick);
  // The opening pause belongs to the first screen only. Later steps answer at once.
  useEffect(() => { const el = root.current, t = setTimeout(() => el?.setAttribute("data-in", ""), 900); return () => clearTimeout(t); }, [root]);
  return <main ref={root} aria-busy={leaving} className={cn("desk auth relative isolate flex min-h-dvh flex-col overflow-hidden bg-[#0b5a33] text-white lg:grid lg:grid-cols-[1.25fr_1fr]", quick && "auth-quick")}>
    <svg data-wave aria-hidden="true" preserveAspectRatio="none" className="absolute inset-0 -z-10 size-full"><defs>{BANDS.map(([a, b], i) => <linearGradient key={a} id={`band${i}`} data-tint="" x1="0" y1="0" x2="1" y2="0.35"><stop offset="0" stopColor={a} /><stop offset="1" stopColor={b} /></linearGradient>)}</defs>
      {BANDS.map(([a], i) => <path key={a} data-band="" fill={`url(#band${i})`} />)}<path data-rim="" fill="#2f9440" /><path data-rim="" fill="#ffb914" /><path data-rim="" fill="var(--card)" /></svg>
    <header className="auth-head flex min-h-[236px] flex-1 flex-col justify-between px-6 pb-9 pt-[calc(22px+env(safe-area-inset-top))] sm:px-10 lg:p-14 lg:pb-16">
      <div className="auth-logo self-start"><div data-logo className="flex items-center gap-3"><img src="/images/shop/logo-mark.webp" alt="" width={240} height={198} className="h-12 w-auto rounded-xl bg-white p-1.5 lg:h-16" /><b className="text-[17px] leading-tight tracking-tight max-[359px]:text-[14px] lg:text-xl">{name}</b></div></div>
      <div data-head key={step} className="flex items-center gap-4 pt-16 lg:pt-28">{mark && <span aria-hidden="true" className="auth-item grid size-14 shrink-0 place-items-center rounded-full border-2 border-turmeric bg-white/10 text-2xl font-bold lg:size-18 lg:text-3xl">{mark}</span>}<div className="min-w-0"><h1 className="auth-title text-[34px] font-semibold leading-[1.1] tracking-[-0.03em] [overflow-wrap:anywhere] lg:text-[60px]">{title}</h1>{sub && <p className="auth-item mt-1.5 text-white/80 lg:mt-3 lg:text-xl">{sub}</p>}</div></div></header>
    <section data-sheet className="auth-sheet grid content-center px-6 pb-[calc(28px+env(safe-area-inset-bottom))] pt-11 text-ink sm:px-10 lg:px-16 lg:py-14"><div key={step} className="mx-auto w-full max-w-[400px]">{children}</div></section>
    <svg data-wave aria-hidden="true" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 z-10 size-full">{FLOOD.map((c) => <path key={c} data-flood="" fill={c} />)}</svg></main>;
}
/** How long the closing sweep takes. Nobody waits for it when motion is reduced. */
export const sweep = () => new Promise<void>((r) => setTimeout(r, matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 560));
