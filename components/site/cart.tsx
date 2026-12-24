"use client";
import { AnimatePresence, motion } from "motion/react";
import { Check, ListChecks, MessageCircle, Minus, Plus, Trash2 } from "lucide-react";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Button, Modal } from "@/components/ui";
import { money } from "@/lib/money";
import type { Text } from "@/lib/site-text";

export interface ListItem { id: string; name: string; detail: string; price: number | null; qty: number }
const Ctx = createContext<{ items: ListItem[]; add: (i: Omit<ListItem, "qty">) => void; setQty: (id: string, q: number) => void; open: () => void; t: Text; ordering: boolean } | null>(null);
export const useList = () => useContext(Ctx)!;
const KEY = "ps-list";

export function ListProvider({ children, t, whatsapp, ordering, shop }: { children: ReactNode; t: Text; whatsapp: string; ordering: boolean; shop: string }) {
  const [items, setItems] = useState<ListItem[]>([]), [show, setShow] = useState(false), [ready, setReady] = useState(false);
  useEffect(() => { try { const v = JSON.parse(localStorage.getItem(KEY) ?? "[]"); if (Array.isArray(v)) setItems(v); } catch { /* storage unavailable */ } setReady(true); }, []);
  useEffect(() => { if (ready) try { localStorage.setItem(KEY, JSON.stringify(items)); } catch { /* storage unavailable */ } }, [items, ready]);
  const v = useMemo(() => ({
    items, t, ordering, open: () => setShow(true),
    add: (i: Omit<ListItem, "qty">) => setItems((l) => (l.some((x) => x.id === i.id) ? l.map((x) => (x.id === i.id ? { ...x, ...i, qty: Math.min(99, x.qty + 1) } : x)) : [...l, { ...i, qty: 1 }])),
    setQty: (id: string, q: number) => setItems((l) => (q <= 0 ? l.filter((x) => x.id !== id) : l.map((x) => (x.id === id ? { ...x, qty: Math.min(99, q) } : x)))),
  }), [items, t, ordering]);
  const total = items.reduce((a, i) => a + (i.price ?? 0) * i.qty, 0), unpriced = items.some((i) => i.price == null);
  const msg = `${shop}\n\n${items.map((i, n) => `${n + 1}. ${i.name}${i.detail ? ` (${i.detail})` : ""} × ${i.qty}${i.price != null ? ` = ${money(i.price * i.qty)}` : ""}`).join("\n")}${total ? `\n\n${t.total}: ${money(total)}` : ""}`;
  return <Ctx value={v}>{children}
    <Modal open={show} onClose={() => setShow(false)} title={t.list} footer={items.length > 0 && <Button asChild size="lg" className="w-full"><a href={`https://wa.me/${whatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(msg)}`} target="_blank" rel="noopener noreferrer"><MessageCircle className="size-5" />{t.send}</a></Button>}>
      {items.length === 0 ? <div className="py-10 text-center"><p className="text-lg font-bold">{t.listEmpty}</p><p className="mt-1 text-soft">{t.listEmptyBody}</p></div> : <>
        <ul className="divide-y divide-line"><AnimatePresence initial={false}>{items.map((i) => <motion.li key={i.id} layout exit={{ opacity: 0, x: -20 }} transition={{ duration: 0.18 }} className="grid grid-cols-[1fr_auto] items-center gap-x-3 py-3">
          <div className="min-w-0"><p className="font-semibold leading-snug">{i.name}</p><p className="text-sm text-soft">{[i.detail, i.price == null ? t.askPrice : money(i.price)].filter(Boolean).join(" · ")}</p></div>
          <div className="flex items-center"><Button variant="ghost" size="icon" aria-label={`${i.qty === 1 ? t.remove : t.less}: ${i.name}`} onClick={() => v.setQty(i.id, i.qty - 1)}>{i.qty === 1 ? <Trash2 className="size-4" /> : <Minus className="size-4" />}</Button><span className="num w-7 text-center font-bold" aria-live="polite">{i.qty}</span><Button variant="ghost" size="icon" aria-label={`${t.more}: ${i.name}`} onClick={() => v.setQty(i.id, i.qty + 1)}><Plus className="size-4" /></Button></div>
        </motion.li>)}</AnimatePresence></ul>
        {total > 0 && <p className="mt-3 flex items-baseline justify-between border-t border-line pt-4 font-bold"><span>{t.total}</span><span className="num text-xl">{money(total)}</span></p>}
        <p className="mt-1 text-sm text-soft">{unpriced && total > 0 ? `${t.someNoPrice} ` : ""}{t.totalNote}</p></>}
    </Modal></Ctx>;
}
export function AddButton({ item, full }: { item: Omit<ListItem, "qty">; full?: boolean }) {
  const { add, t, ordering } = useList(), [done, setDone] = useState(0);
  useEffect(() => { if (done) { const x = setTimeout(() => setDone(0), 1300); return () => clearTimeout(x); } }, [done]);
  if (!ordering) return null;
  return <Button variant={full ? "primary" : "outline"} size={full ? "lg" : "sm"} className={full ? "" : "min-h-11 w-full"} aria-label={`${t.add}: ${item.name}`} onClick={() => { add(item); setDone((n) => n + 1); }}>
    <AnimatePresence mode="wait" initial={false}><motion.span key={done ? "y" : "n"} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.6, opacity: 0 }} transition={{ duration: 0.12 }} className="inline-flex items-center gap-1.5">{done ? <><Check className="size-4" />{t.added}</> : <><Plus className="size-4" />{t.add}</>}</motion.span></AnimatePresence></Button>;
}
export function ListButton() {
  const { items, open, t } = useList(), n = items.reduce((a, i) => a + i.qty, 0);
  return <button type="button" onClick={open} className="relative inline-flex min-h-11 items-center gap-2 rounded-lg bg-turmeric px-3.5 font-bold text-turmeric-ink transition hover:brightness-95" aria-label={`${t.list} (${n})`}><ListChecks className="size-5" /><span className="hidden sm:inline">{t.list}</span><motion.span key={n} initial={{ scale: 1.5 }} animate={{ scale: 1 }} className="num min-w-4 text-center">{n}</motion.span></button>;
}
