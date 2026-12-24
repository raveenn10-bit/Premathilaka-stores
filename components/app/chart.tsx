"use client";
import { motion } from "motion/react";
import { useState } from "react";
import { money } from "@/lib/money";

const short = (c: number) => { const r = c / 100; return r >= 1e6 ? `${+(r / 1e6).toFixed(1)}M` : r >= 1000 ? `${+(r / 1000).toFixed(1)}K` : String(Math.round(r)); };
/** Grouped daily bars. Each branch keeps its color slot whichever branches are shown. */
export function Bars({ days, series }: { days: string[]; series: { id: string; name: string; slot: number; values: number[] }[] }) {
  const [at, setAt] = useState<number | null>(null), max = Math.max(0, ...series.flatMap((s) => s.values));
  if (!max) return <p className="grid h-56 place-items-center px-6 text-center text-soft">No sales in the last 14 days. The chart starts with your first bill.</p>;
  const p = 10 ** Math.floor(Math.log10(max)), top = [1, 2, 2.5, 5, 10].map((k) => k * p).find((k) => k >= max)!, lbl = (d: string) => `${+d.slice(8)}/${+d.slice(5, 7)}`;
  return <div className="px-4 pb-4 sm:px-5"><div className="flex min-h-7 flex-wrap items-center gap-x-4 text-sm">{at != null ? <p role="status"><b>{lbl(days[at])}</b> {series.map((s) => `${s.name}: ${money(s.values[at])}`).join(", ")}</p> : series.length > 1 && series.map((s) => <span key={s.id} className="flex items-center gap-1.5"><span className="size-3 rounded-sm" style={{ background: `var(--s${(s.slot % 4) + 1})` }} />{s.name}</span>)}</div>
    <div className="relative mt-1 h-52" onPointerLeave={() => setAt(null)}>{[1, 0.5, 0].map((f) => <div key={f} className="absolute inset-x-0 border-t border-line" style={{ top: `${(1 - f) * 88}%` }}><span className="num absolute left-0 top-0.5 text-xs text-soft">{f > 0 && short(top * f)}</span></div>)}
      <div className="absolute inset-0 flex pl-9">{days.map((d, i) => <button key={d} type="button" aria-label={`${d}: ${series.map((s) => `${s.name} ${money(s.values[i])}`).join(", ")}`} onPointerEnter={() => setAt(i)} onFocus={() => setAt(i)} onBlur={() => setAt(null)} className="flex h-full min-w-0 flex-1 flex-col hover:bg-sunk/70"><span className="flex h-[88%] w-full items-end justify-center gap-0.5">{series.map((s) => <motion.span key={s.id} className="w-full max-w-3 origin-bottom rounded-t" initial={{ scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ duration: 0.45, delay: i * 0.015, ease: "easeOut" }} style={{ height: `${(Math.max(0, s.values[i]) / top) * 100}%`, background: `var(--s${(s.slot % 4) + 1})` }} />)}</span><span className={`num grid flex-1 place-items-center text-xs text-soft ${i % 2 ? "max-sm:hidden" : ""}`}>{lbl(d)}</span></button>)}</div></div></div>;
}
