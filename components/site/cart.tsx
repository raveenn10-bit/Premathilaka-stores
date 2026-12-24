"use client";
import { AnimatePresence, motion } from "motion/react";
import { Check, Heart, Minus, Plus, ShoppingBag, ShoppingBasket, Trash2 } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Button } from "@/components/ui";
import { api } from "@/lib/client";
import { cn } from "@/lib/cn";
import { mediaUrl } from "@/lib/identity";
import { money } from "@/lib/money";
import type { Lang, Text } from "@/lib/site-text";
import { Sheet } from "./sheet";

export interface CartItem { id: string; slug?: string; name: string; detail: string; price: number | null; image?: string | null; qty: number }
type New = Omit<CartItem, "qty">;
export interface Checked { items: { id: string; ok: boolean; in_stock: 0 | 1 | null; price_cents: number | null; line_cents: number | null }[]; total_cents: number; unpriced: boolean }
interface Shop { items: CartItem[]; count: number; ready: boolean; setQty: (i: New, q: number) => void; clear: () => void; openCart: () => void; wish: string[]; toggleWish: (id: string) => void; seen: string[]; see: (id: string) => void; t: Text; lang: Lang; ordering: boolean; branch: string; whatsapp: string; say: (s: string) => void }
const Ctx = createContext<Shop | null>(null);
export const useShop = () => useContext(Ctx)!;

/** Kept on this device only. */
function useStored<T>(key: string, empty: T) {
  const [v, set] = useState<T>(empty), [ready, setReady] = useState(false);
  useEffect(() => { try { const s = JSON.parse(localStorage.getItem(key) ?? "null"); if (Array.isArray(s)) set(s as T); } catch { /* storage unavailable */ } setReady(true); }, [key]);
  useEffect(() => { if (ready) try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* storage unavailable */ } }, [key, v, ready]);
  return [v, set, ready] as const;
}
export function ShopProvider({ children, t, lang, whatsapp, ordering, branch }: { children: ReactNode; t: Text; lang: Lang; whatsapp: string; ordering: boolean; branch: string }) {
  const [items, setItems, ready] = useStored<CartItem[]>("ps-list", []), [wish, setWish] = useStored<string[]>("ps-wish", []), [seen, setSeen] = useStored<string[]>("ps-seen", []), [show, setShow] = useState(false), [msg, say] = useState(""), path = usePathname();
  useEffect(() => setShow(false), [path]);
  const setQty = useCallback((i: New, q: number) => setItems((l) => (q <= 0 ? l.filter((x) => x.id !== i.id) : l.some((x) => x.id === i.id) ? l.map((x) => (x.id === i.id ? { ...x, ...i, qty: Math.min(99, q) } : x)) : [...l, { ...i, qty: Math.min(99, q) }])), [setItems]);
  const see = useCallback((id: string) => setSeen((l) => [id, ...l.filter((x) => x !== id)].slice(0, 12)), [setSeen]);
  const v = useMemo<Shop>(() => ({ items, count: items.reduce((a, i) => a + i.qty, 0), ready, setQty, clear: () => setItems([]), openCart: () => setShow(true), wish, toggleWish: (id) => setWish((l) => (l.includes(id) ? l.filter((x) => x !== id) : [id, ...l].slice(0, 40))), seen, see, t, lang, ordering, branch, whatsapp, say }), [items, ready, setQty, setItems, wish, setWish, seen, see, t, lang, ordering, branch, whatsapp]);
  return <Ctx value={v}>{children}<p className="sr-only" aria-live="polite">{msg}</p><CartDrawer open={show} onClose={() => setShow(false)} /></Ctx>;
}
/** The server decides prices, offers and stock; what the browser saved is only a list of items. */
export function useChecked(on: boolean) {
  const { items, branch, setQty } = useShop(), [r, setR] = useState<Checked | null>(null), [changed, setChanged] = useState(false), [failed, setFailed] = useState(false), key = items.map((i) => `${i.id}:${i.qty}`).join();
  useEffect(() => {
    if (!on || !items.length) { setR(null); return; }
    let live = true;
    const x = setTimeout(() => api<Checked>("/public/cart", { body: { branch, items: items.map(({ id, qty }) => ({ id, qty })) } }).then((d) => {
      if (!live) return; setR(d); setFailed(false);
      for (const c of d.items) { const i = items.find((y) => y.id === c.id); if (i && c.ok && c.price_cents !== i.price) { setChanged(true); setQty({ ...i, price: c.price_cents }, i.qty); } }
    }).catch(() => live && setFailed(true)), 200);
    return () => { live = false; clearTimeout(x); };
    /* oxlint-disable-next-line react/exhaustive-deps */
  }, [key, on, branch]);
  return { r, changed, failed };
}
export function Lines({ r }: { r: Checked | null }) {
  const { items, t, setQty } = useShop();
  return <ul className="divide-y divide-line"><AnimatePresence initial={false}>{items.map((i) => {
    const c = r?.items.find((x) => x.id === i.id), bad = c && (!c.ok || c.in_stock === 0);
    return <motion.li key={i.id} layout exit={{ opacity: 0, x: 24 }} transition={{ duration: 0.18 }} className="grid grid-cols-[72px_1fr] gap-x-4 py-4">
      <span className="grid size-[72px] place-items-center overflow-hidden rounded-lg border border-line bg-white">{i.image ? <img src={mediaUrl(i.image)} alt="" width={72} height={72} className={cn("size-full object-contain p-1", bad && "opacity-40")} /> : <ShoppingBasket className="size-7 text-brand/30" strokeWidth={1.4} />}</span>
      <div className="min-w-0"><div className="flex items-start gap-2"><div className="min-w-0 flex-1"><p className="font-semibold leading-snug">{i.slug ? <Link href={`/products/${i.slug}`} className="hover:underline">{i.name}</Link> : i.name}</p>{i.detail && <p className="text-sm text-soft">{i.detail}</p>}</div><button type="button" onClick={() => setQty(i, 0)} aria-label={`${t.remove}: ${i.name}`} className="-mr-2 -mt-2 grid size-11 shrink-0 place-items-center rounded-lg text-soft hover:bg-sunk hover:text-chili"><Trash2 className="size-4" /></button></div>
        {bad ? <p className="mt-1 text-sm font-semibold text-chili">{c.ok ? t.outStock : t.gone}</p> : <div className="mt-1 flex items-center justify-between gap-2"><Stepper item={i} /><b className="num">{i.price == null ? <span className="text-sm">{t.askPrice}</span> : money(i.price * i.qty)}</b></div>}</div>
    </motion.li>; })}</AnimatePresence></ul>;
}
function CartDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { items, count, t, ordering } = useShop(), { r, changed, failed } = useChecked(open), rough = items.reduce((a, i) => a + (i.price ?? 0) * i.qty, 0), total = r?.total_cents ?? rough;
  return <Sheet open={open} onClose={onClose} side="right" title={`${t.cart}${count ? ` (${count})` : ""}`} close={t.close} footer={items.length > 0 && <>
    <p className="flex items-baseline justify-between font-bold"><span>{t.subtotal}</span><span className="num text-xl">{total ? money(total) : t.askPrice}</span></p><p className="mb-3 mt-1 text-sm text-soft">{r?.unpriced && total > 0 ? `${t.someNoPrice} ` : ""}{t.totalNote}</p>
    {ordering ? <Button asChild size="lg" className="w-full"><Link href="/checkout">{t.checkout}</Link></Button> : <p className="font-semibold">{t.noOrder}</p>}</>}>
    {items.length === 0 ? <div className="grid justify-items-center gap-2 py-16 text-center"><ShoppingBag className="mb-2 size-12 text-brand/30" strokeWidth={1.25} /><p className="text-lg font-bold">{t.cartEmpty}</p><p className="max-w-xs text-soft">{t.cartEmptyBody}</p><Button asChild variant="outline" className="mt-3"><Link href="/products" onClick={onClose}>{t.shop}</Link></Button></div>
      : <>{changed && <p className="rounded-lg bg-amber-soft px-4 py-2.5 text-sm text-amber-ink">{t.changed}</p>}{failed && <p className="text-sm text-soft">{t.totalNote}</p>}<Lines r={r} /></>}
  </Sheet>;
}
export function Stepper({ item, big }: { item: New; big?: boolean }) {
  const { items, setQty, t } = useShop(), q = items.find((x) => x.id === item.id)?.qty ?? 0, b = cn("grid shrink-0 place-items-center transition-colors hover:bg-brand-soft", big ? "size-12" : "size-11");
  return <div className="inline-flex items-center overflow-hidden rounded-lg border border-line bg-card" role="group" aria-label={`${t.qty}: ${item.name}`}><button type="button" className={b} aria-label={t.less} onClick={() => setQty(item, q - 1)}><Minus className="size-4" /></button><span className="relative grid h-6 w-7 place-items-center overflow-hidden"><AnimatePresence mode="popLayout" initial={false}><motion.span key={q} initial={{ y: 14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -14, opacity: 0 }} transition={{ duration: 0.16 }} className="num font-bold">{q}</motion.span></AnimatePresence></span><button type="button" className={b} aria-label={t.more} onClick={() => setQty(item, q + 1)}><Plus className="size-4" /></button></div>;
}
export function AddButton({ item, out, full }: { item: New; out?: boolean; full?: boolean }) {
  const { items, setQty, t, ordering, say, openCart } = useShop(), q = items.find((x) => x.id === item.id)?.qty ?? 0, [pick, setPick] = useState(1), [done, setDone] = useState(false);
  useEffect(() => { if (done) { const x = setTimeout(() => setDone(false), 1400); return () => clearTimeout(x); } }, [done]);
  if (!ordering) return null;
  if (out) return <Button variant="outline" size={full ? "lg" : "md"} disabled className="w-full">{t.outStock}</Button>;
  if (!full) return q ? <Stepper item={item} /> : <Button variant="outline" className="w-full border-brand/35 text-brand hover:border-brand hover:bg-brand hover:text-white" aria-label={`${t.addCart}: ${item.name}`} onClick={() => { setQty(item, 1); say(`${item.name}: ${t.added}`); }}><Plus className="size-4" />{t.add}</Button>;
  return <div className="flex flex-wrap gap-3"><div className="inline-flex items-center rounded-lg border border-line bg-card" role="group" aria-label={t.qty}><button type="button" aria-label={t.less} disabled={pick < 2} onClick={() => setPick(pick - 1)} className="grid size-13 place-items-center disabled:opacity-35"><Minus className="size-4" /></button><span className="num w-8 text-center text-lg font-bold" aria-live="polite">{pick}</span><button type="button" aria-label={t.more} onClick={() => setPick(Math.min(99, pick + 1))} className="grid size-13 place-items-center"><Plus className="size-4" /></button></div>
    <Button size="lg" className="min-w-44 flex-1" onClick={() => { setQty(item, q + pick); setDone(true); setPick(1); say(`${item.name}: ${t.added}`); setTimeout(openCart, 350); }}>{done ? <><Check className="size-5" />{t.added}</> : <><ShoppingBag className="size-5" />{t.addCart}</>}</Button></div>;
}
export function WishButton({ id, name, label }: { id: string; name: string; label?: boolean }) {
  const { wish, toggleWish, t } = useShop(), on = wish.includes(id);
  return <button type="button" aria-pressed={on} aria-label={`${on ? t.unsave : t.save}: ${name}`} onClick={() => toggleWish(id)} className={cn("grid place-items-center", label ? "inline-flex min-h-11 items-center gap-2 rounded-lg px-3 font-semibold hover:bg-sunk" : "size-11")}><motion.span key={String(on)} initial={{ scale: 0.7 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 500, damping: 18 }}><Heart className={cn("size-5", on ? "fill-chili text-chili" : "text-ink/60")} /></motion.span>{label && (on ? t.unsave : t.save)}</button>;
}
