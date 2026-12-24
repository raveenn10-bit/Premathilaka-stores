"use client";
import { Banknote, Camera, CreditCard, Landmark, LayoutDashboard, Minus, Package, PauseCircle, Plus, Search, ShoppingCart, Trash2, UserPlus, UserRound, WifiOff, X, HandCoins } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Badge, Button, Empty, Field, Input, Modal, Notice, Switch } from "@/components/ui";
import { media, newKey, useApi, when, type ApiError } from "@/lib/client";
import { cn } from "@/lib/cn";
import { amount, lineGross, money, parseCents, qtyText } from "@/lib/money";
import { Brand } from "./shell";
import { api, FormDialog, useApproval, useDebounced, type Any } from "./kit";
import { ReceiptView } from "./receipt";
import { Scanner } from "./scanner";
import { useSession } from "./session";

const fail = (m: string) => { toast.error(m); };
interface Line { id: string; pid: string; pack: string | null; qty: number; level: "retail" | "wholesale"; custom: number | null; disc: number }
interface Cart { key: string; lines: Line[]; disc: number; customer: Any | null; sent: boolean }
const blank = (): Cart => ({ key: newKey(), lines: [], disc: 0, customer: null, sent: false });
const loose = (u: string) => ["kg", "g", "l", "ml", "m"].includes(u);
const METHODS = [["cash", "Cash", Banknote], ["card", "Card", CreditCard], ["bank_transfer", "Transfer", Landmark], ["credit", "Credit", HandCoins]] as const;

export function Till() {
  const s = useSession(), slot = `ps-cart-${s.user.id}-${s.branch}`;
  const { data: cat, error, loading, reload } = useApi(`/pos/catalogue?branch=${s.branch}`);
  const [cart, setCart] = useState<Cart>(blank), [ready, setReady] = useState(""), [q, setQ] = useState(""), [cid, setCid] = useState(""), [shown, setShown] = useState(60);
  const [view, setView] = useState<"" | "cart" | "pay" | "scan" | "held" | "customer" | "open" | "hold" | "disc">(""), [edit, setEdit] = useState<Line | null>(null), [sale, setSale] = useState<Any | null>(null), search = useRef<HTMLInputElement>(null);
  useEffect(() => { let c = blank(); try { const v = JSON.parse(localStorage.getItem(slot) ?? ""); if (v?.key && Array.isArray(v.lines)) c = v; } catch { /* nothing saved */ } setCart(c); setReady(slot); }, [slot]);
  useEffect(() => { if (ready === slot) try { localStorage.setItem(slot, JSON.stringify(cart)); } catch { /* storage unavailable */ } }, [cart, ready, slot]);

  const byId = useMemo(() => new Map<string, Any>((cat?.products ?? []).map((p: Any) => [p.id, p])), [cat]);
  const promo = useMemo(() => { const m = new Map<string, number>(); for (const p of cat?.promos ?? []) m.set(p.product_id, Math.min(m.get(p.product_id) ?? Infinity, p.price_cents)); return m; }, [cat]);
  const priceOf = useCallback((l: Line) => { const p = byId.get(l.pid), k = l.pack ? cat?.packs.find((x: Any) => x.id === l.pack) : null, src = l.pack ? k : p; if (!src) return null; if (l.custom != null) return l.custom; const base = l.level === "wholesale" ? src.wholesale_cents : src.retail_cents, o = promo.get(l.pid); return !l.pack && l.level === "retail" && o != null && base != null ? Math.min(base, o) : base; }, [byId, cat, promo]);
  const rows = cart.lines.map((l) => { const p = byId.get(l.pid), k = l.pack ? cat?.packs.find((x: Any) => x.id === l.pack) : null, price = priceOf(l); return { l, p, k, price, gross: price == null ? 0 : lineGross(price, l.qty) }; });
  const gross = rows.reduce((a, r) => a + r.gross, 0), sub = gross - cart.lines.reduce((a, l) => a + l.disc, 0), total = Math.max(0, sub - cart.disc), count = cart.lines.length;
  const broken = rows.some((r) => !r.p || r.price == null);

  const change = (f: (c: Cart) => Cart) => { if (cart.sent) return fail("This bill was sent but not confirmed. Press Pay to check it before changing anything."); setCart(f); };
  const add = useCallback((p: Any, pack: Any | null = null) => {
    if (cart.sent) return fail("Finish checking the last bill first.");
    const units = pack?.units ?? 1, inCart = cart.lines.filter((l) => l.pid === p.id).reduce((a, l) => a + l.qty * (l.pack ? (cat?.packs.find((x: Any) => x.id === l.pack)?.units ?? 1) : 1), 0);
    if ((pack ? pack.retail_cents : p.retail_cents) == null) return fail("This item has no selling price.");
    if (inCart + 1000 * units > p.stock_milli && !(loose(p.uom) && inCart < p.stock_milli)) return fail(`Only ${qtyText(p.stock_milli)} of ${p.name} in stock.`);
    navigator.vibrate?.(15);
    setCart((c) => { const i = c.lines.findIndex((l) => l.pid === p.id && l.pack === (pack?.id ?? null) && l.level === "retail" && l.custom == null && !l.disc); return { ...c, lines: i >= 0 ? c.lines.map((l, j) => (j === i ? { ...l, qty: l.qty + 1000 } : l)) : [...c.lines, { id: newKey(), pid: p.id, pack: pack?.id ?? null, qty: 1000, level: "retail", custom: null, disc: 0 }] }; });
  }, [cart, cat]);
  const code = useCallback((raw: string) => {
    const c = raw.trim(); if (!c || !cat) return false;
    const p = cat.products.find((x: Any) => x.barcode === c || x.sku.toLowerCase() === c.toLowerCase());
    if (p) { add(p); return true; }
    const k = cat.packs.find((x: Any) => x.barcode === c);
    if (k && byId.get(k.product_id)) { add(byId.get(k.product_id)!, k); return true; }
    return false;
  }, [cat, add, byId]);
  // Bluetooth and USB scanners type fast and finish with Enter; people do not.
  useEffect(() => {
    let buf = "", at = 0;
    const f = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement; if (el.closest("input,textarea,select,[role=dialog]") || e.ctrlKey || e.metaKey) return;
      const t = performance.now(); if (t - at > 60) buf = ""; at = t;
      if (e.key === "Enter") { if (buf.length >= 4) { e.preventDefault(); if (!code(buf)) toast.error(`No product has barcode ${buf}`); } buf = ""; } else if (e.key.length === 1) buf += e.key;
    };
    addEventListener("keydown", f); return () => removeEventListener("keydown", f);
  }, [code]);

  const list = useMemo(() => { const w = q.trim().toLowerCase().split(/\s+/).filter(Boolean); return (cat?.products ?? []).filter((p: Any) => (!cid || (cid === "quick" ? p.quick_add : p.category_id === cid)) && (!w.length || w.every((x) => [p.name, p.name_si, p.brand, p.pack_size, p.sku, p.barcode].join(" ").toLowerCase().includes(x)))); }, [cat, q, cid]);
  const usedCats = (cat?.categories ?? []).filter((c: Any) => cat.products.some((p: Any) => p.category_id === c.id)), quick = cat?.products.some((p: Any) => p.quick_add);
  const pay = () => { if (!cat?.session) return setView("open"); if (broken) return fail("Remove items that are no longer for sale."); setView("pay"); };

  const Bill = <><div className="flex items-center gap-2 border-b border-line p-3">
      <Button variant="outline" className="min-w-0 flex-1 justify-start" onClick={() => setView("customer")}>{cart.customer ? <><UserRound className="size-4 shrink-0" /><span className="truncate">{cart.customer.name}</span><span className="num ml-auto text-sm text-soft">{cart.customer.points_balance} pts</span></> : <><UserPlus className="size-4" />Add customer</>}</Button>
      {cart.customer && <Button variant="ghost" size="icon" aria-label="Remove customer" onClick={() => change((c) => ({ ...c, customer: null }))}><X className="size-4" /></Button>}
      <Button variant="ghost" size="icon" aria-label="Hold this bill" disabled={!count || cart.sent} onClick={() => setView("hold")}><PauseCircle className="size-5" /></Button></div>
    <div className="min-h-0 flex-1 overflow-y-auto">{count === 0 ? <Empty title="No items yet">Tap a product or scan its barcode.</Empty> : <ul><AnimatePresence initial={false}>{rows.map(({ l, p, k, price, gross: g }) => <motion.li key={l.id} layout="position" initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.15 }} className="border-b border-line px-3 py-2">
      <div className="flex items-start justify-between gap-2"><button type="button" className="min-h-11 flex-1 text-left leading-snug" onClick={() => !cart.sent && p && setEdit(l)}><b>{p ? [p.brand !== p.name && p.brand, p.name].filter(Boolean).join(" ") : "No longer for sale"}</b> <span className="text-sm text-soft">{k?.label ?? p?.pack_size}</span><span className="num block text-sm text-soft">{amount(price)}{l.custom != null && " custom"}{l.level === "wholesale" && " wholesale"}{!l.pack && l.custom == null && l.level === "retail" && promo.has(l.pid) && " offer"}{l.disc > 0 && ` · discount ${amount(l.disc)}`}</span></button><b className="num pt-0.5">{amount(g - l.disc)}</b></div>
      <div className="flex items-center"><Button variant="outline" size="icon" aria-label={l.qty <= 1000 ? `Remove ${p?.name}` : `One less ${p?.name}`} onClick={() => change((c) => ({ ...c, lines: l.qty <= 1000 ? c.lines.filter((x) => x.id !== l.id) : c.lines.map((x) => (x.id === l.id ? { ...x, qty: x.qty - 1000, disc: 0 } : x)) }))}>{l.qty <= 1000 ? <Trash2 className="size-4" /> : <Minus className="size-4" />}</Button><button type="button" className="num min-h-11 min-w-16 px-2 text-lg font-bold" aria-label="Change quantity" onClick={() => !cart.sent && p && setEdit(l)}>{qtyText(l.qty)}</button><Button variant="outline" size="icon" aria-label={`One more ${p?.name}`} disabled={!p || (l.qty + 1000) * (k?.units ?? 1) > p.stock_milli} onClick={() => change((c) => ({ ...c, lines: c.lines.map((x) => (x.id === l.id ? { ...x, qty: x.qty + 1000 } : x)) }))}><Plus className="size-4" /></Button></div></motion.li>)}</AnimatePresence></ul>}</div>
    {count > 0 && <div className="border-t border-line p-3 pb-[max(12px,env(safe-area-inset-bottom))]">{cart.sent && <div className="mb-2"><Notice>The last payment was not confirmed. Press Pay to check it. It will not be charged twice.</Notice></div>}
      {s.can("pos.discount") && <button type="button" className="flex min-h-11 w-full items-center justify-between text-left" disabled={cart.sent} onClick={() => setView("disc")}><span className="font-semibold text-brand underline underline-offset-4">Bill discount</span><span className="num">{cart.disc ? `-${amount(cart.disc)}` : "None"}</span></button>}
      <Button size="lg" variant="accent" className="min-h-15 w-full justify-between text-xl" onClick={pay}><span>Pay</span><span className="num">{money(total)}</span></Button></div>}</>;

  return <div className="desk flex h-dvh flex-col bg-frame"><header className="flex min-h-16 items-center gap-1.5 px-2 text-white sm:gap-2 sm:px-4"><span className="mr-3 hidden min-w-0 lg:block"><Brand name={s.business.name ?? ""} /></span><Button asChild variant="ghost" size="icon" className="text-white hover:bg-white/10"><Link href={s.can("reports.view") ? "/admin" : "/admin/sales"} aria-label="Management"><LayoutDashboard className="size-5" /></Link></Button>
        {s.branches.length > 1 ? <select aria-label="Branch" value={s.branch} onChange={(e) => s.setBranch(e.target.value)} className="min-h-11 min-w-0 flex-1 truncate rounded-xl bg-white/10 px-3 font-semibold lg:mr-auto lg:max-w-60 [&>option]:text-black">{s.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select> : <p className="min-w-0 flex-1 truncate font-semibold lg:mr-auto">{s.branches[0].name}</p>}
        {!s.online && <span role="status" className="flex items-center gap-1 rounded bg-[#b3341c] px-2 py-1 text-sm font-semibold"><WifiOff className="size-4" />Offline</span>}
        <Button variant="ghost" className="px-3 text-white hover:bg-white/10" onClick={() => setView("held")}><PauseCircle className="size-5 max-sm:hidden" />Held</Button><Button asChild variant="ghost" className="px-3 text-white hover:bg-white/10"><Link href="/admin/cash">{cat && !cat.session ? <span className="text-turmeric">Open drawer</span> : "Drawer"}</Link></Button><span className="hidden items-center gap-2.5 pl-2 lg:flex"><span className="grid size-9 place-items-center rounded-full bg-turmeric font-bold text-turmeric-ink">{s.user.name.slice(0, 1).toUpperCase()}</span><span className="text-sm leading-tight"><b className="block">{s.user.name}</b><span className="text-white/65">{s.user.role_name}</span></span></span></header>
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-t-3xl bg-paper lg:grid lg:grid-cols-[1fr_400px]"><div className="flex min-h-0 min-w-0 flex-1 flex-col">
      <div className="grid gap-3 p-3 pb-2 lg:px-5 lg:pt-4"><div className="flex gap-2"><form className="relative flex-1" onSubmit={(e) => { e.preventDefault(); if (code(q)) setQ(""); else if (list.length === 1) { add(list[0]); setQ(""); } else if (!list.length) toast.error("No product matches."); }}><Search className="pointer-events-none absolute left-3 top-3 size-5 text-soft" /><Input ref={search} type="search" aria-label="Search products" placeholder="Name, product ID or barcode" enterKeyHint="go" value={q} onChange={(e) => { setQ(e.target.value); setShown(60); }} className="pl-10" /></form><Button size="icon" aria-label="Scan with camera" onClick={() => setView("scan")}><Camera className="size-5" /></Button></div>
        {(usedCats.length > 0 || quick) && <div className="flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]">{[["", "All"], ...(quick ? [["quick", "Quick picks"]] : []), ...usedCats.map((c: Any) => [c.id, c.name])].map(([id, l]) => <button key={id} type="button" aria-pressed={cid === id} onClick={() => { setCid(id); setShown(60); }} className={cn("min-h-11 whitespace-nowrap rounded-full border border-line px-4 text-[15px] font-semibold transition-colors", cid === id ? "border-frame bg-frame text-white dark:border-turmeric dark:bg-turmeric dark:text-turmeric-ink" : "bg-card hover:border-soft")}>{l}</button>)}</div>}</div>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-28 pt-1 lg:px-5 lg:pb-5">{error ? <Notice tone="bad">{error.message}</Notice> : loading && !cat ? <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 xl:grid-cols-6">{Array.from({ length: 12 }, (_, i) => <div key={i} className="skeleton aspect-[3/4]" />)}</div>
        : !cat?.products.length ? <Empty title="No products are on sale yet" action={s.can("products.view") && <Button asChild variant="outline"><Link href="/admin/products">Go to products</Link></Button>}>Set selling prices and approve products to see them here.</Empty> : !list.length ? <Empty title="No product matches">Check the spelling, or scan the barcode.</Empty>
        : <><ul className="grid grid-cols-2 gap-2.5 min-[420px]:grid-cols-3 sm:grid-cols-4 lg:gap-3 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-6">{list.slice(0, shown).map((p: Any) => { const out = p.stock_milli <= 0, packs = cat.packs.filter((k: Any) => k.product_id === p.id && k.retail_cents != null), o = promo.get(p.id), n = cart.lines.filter((l) => l.pid === p.id).length; return <li key={p.id} className={cn("flex flex-col overflow-hidden rounded-2xl border bg-card transition-[border-color,box-shadow] hover:shadow-[0_8px_24px_rgb(13_21_17/.10)]", n > 0 ? "border-turmeric ring-1 ring-turmeric" : "border-line")}><button type="button" disabled={out} onClick={() => add(p)} className="relative flex flex-1 flex-col text-left transition active:scale-[.97] disabled:opacity-45">
            {p.image ? <img src={media(p.image)} alt="" loading="lazy" className="aspect-[4/3] w-full bg-white object-contain p-2" /> : <span className="grid aspect-[4/3] w-full place-items-center bg-sunk text-soft"><Package className="size-6" /></span>}{n > 0 && <span className="num pop absolute right-2 top-2 grid h-7 min-w-7 place-items-center rounded-full bg-turmeric px-1.5 text-sm font-bold text-turmeric-ink">{qtyText(cart.lines.filter((l) => l.pid === p.id).reduce((a, l) => a + l.qty, 0))}</span>}
            <span className="flex flex-1 flex-col p-3"><span className="line-clamp-3 text-sm font-semibold leading-tight">{p.brand && p.brand !== p.name ? `${p.brand} ` : ""}{p.name}</span><span className="text-xs text-soft">{p.pack_size}</span><span className={cn("num mt-auto pt-1.5 text-[17px] font-bold", o != null && "text-chili")}>{amount(o != null ? Math.min(o, p.retail_cents) : p.retail_cents)}{loose(p.uom) && <small>/{p.uom}</small>}</span><span className={cn("num text-xs", out ? "text-chili" : "text-soft")}>{out ? "Out of stock" : `${qtyText(p.stock_milli)} left`}</span></span></button>
            {packs.map((k: Any) => <button key={k.id} type="button" disabled={p.stock_milli < k.units * 1000} onClick={() => add(p, k)} className="num min-h-11 border-t border-line px-2 text-left text-xs font-semibold hover:bg-sunk disabled:opacity-45">{k.label} ({k.units}) {amount(k.retail_cents)}</button>)}</li>; })}</ul>{list.length > shown && <div className="p-4 text-center"><Button variant="outline" onClick={() => setShown(shown + 120)}>Show more</Button></div>}</>}</div></div>
    <aside className="hidden min-h-0 flex-col overflow-hidden border-l border-line bg-card lg:flex" aria-label="Current bill"><p className="flex items-baseline justify-between px-4 pb-1 pt-4"><b className="text-xl tracking-tight">Current bill</b><span className="num text-soft">{count} {count === 1 ? "item" : "items"}</span></p>{Bill}</aside></div>
    <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-card p-2 pb-[max(8px,env(safe-area-inset-bottom))] lg:hidden"><Button size="lg" variant={count ? "accent" : "outline"} className="w-full justify-between text-lg" onClick={() => setView("cart")}><span className="flex items-center gap-2"><ShoppingCart className="size-5" />{count ? `${count} ${count === 1 ? "item" : "items"}` : "Bill is empty"}</span><motion.span key={total} initial={{ scale: 1.08 }} animate={{ scale: 1 }} className="num">{money(total)}</motion.span></Button></div>

    {view === "cart" && <Modal open onClose={() => setView("")} title="Bill"><div className="-mx-5 -my-4 flex h-[75dvh] flex-col">{Bill}</div></Modal>}
    {view === "scan" && <Scanner onClose={() => setView("")} onCode={(c) => { if (code(c)) toast.success("Added"); else toast.error(`No product has barcode ${c}`); }} />}
    {view === "disc" && <FormDialog title="Bill discount" fields={[{ name: "disc", label: "Discount amount (Rs.)", kind: "money", full: true, hint: `Bill before discount: ${money(sub)}` }]} data={{ disc: cart.disc || null }} submit="Apply" onClose={() => setView("")} onSubmit={async (v) => { if ((v.disc ?? 0) > sub) throw new Error("That is more than the bill."); change((c) => ({ ...c, disc: v.disc ?? 0 })); }} />}
    {view === "open" && <FormDialog title="Open your cash drawer" description="Count the cash in the drawer before the first sale." submit="Open drawer" fields={[{ name: "opening_cents", label: "Opening cash (Rs.)", kind: "money", required: true, full: true }]} onClose={() => setView("")} onSubmit={async (v) => { await api("/cash/open", { body: v }); await reload(); toast.success("Drawer opened"); }} />}
    {view === "hold" && <FormDialog title="Hold this bill" submit="Hold" fields={[{ name: "label", label: "Name for this bill", required: true, full: true, placeholder: "Customer name or description" }]} data={{ label: cart.customer?.name ?? "" }} onClose={() => setView("")} onSubmit={async (v) => { await api("/held", { body: { label: v.label, cart: { lines: cart.lines, disc: cart.disc, customer: cart.customer } } }); setCart(blank()); toast.success("Bill held"); }} />}
    {view === "held" && <Held onClose={() => setView("")} busy={count > 0} onResume={(c) => { setCart({ ...blank(), ...c }); setView(innerWidth < 1024 ? "cart" : ""); }} />}
    {view === "customer" && <CustomerPick onClose={() => setView("")} onPick={(c) => { change((x) => ({ ...x, customer: c })); setView(""); }} />}
    {edit && <EditLine line={edit} p={byId.get(edit.pid)!} k={cat?.packs.find((x: Any) => x.id === edit.pack)} canDiscount={s.can("pos.discount")} price={priceOf({ ...edit, custom: null })} onClose={() => setEdit(null)} onSave={(l) => change((c) => ({ ...c, lines: c.lines.map((x) => (x.id === l.id ? l : x)) }))} />}
    {view === "pay" && cat && <Checkout cart={cart} total={total} rule={cat.loyalty} onClose={() => setView("")} onSent={(v) => setCart((c) => ({ ...c, sent: v }))} onRefresh={reload} onDone={(r) => { setCart(blank()); setView(""); setSale(r); void reload(); }} />}
    {sale && <Modal open onClose={() => { setSale(null); }} title={sale.change_cents > 0 ? `Change ${money(sale.change_cents)}` : "Sale complete"} description={sale.invoice_no} footer={<Button size="lg" className="w-full" onClick={() => setSale(null)}>Next customer</Button>}><ReceiptView s={sale} ctx={s} /></Modal>}
  </div>;
}

function EditLine({ line, p, k, price, canDiscount, onClose, onSave }: { line: Line; p: Any; k?: Any; price: number | null; canDiscount: boolean; onClose: () => void; onSave: (l: Line) => void }) {
  const weigh = loose(p.uom) && !line.pack, src = k ?? p;
  return <FormDialog title={`${p.name}${k ? ` ${k.label}` : ""}`} submit="Update" onClose={onClose} fields={[{ name: "qty", label: weigh ? `Quantity (${p.uom})` : "Quantity", kind: "qty", required: true }, { name: "custom", label: "Custom price (Rs.)", kind: "money", hint: `Normal price ${amount(price)}${src.mrp_cents ? `, MRP ${amount(src.mrp_cents)}` : ""}. Needs approval.` }, ...(canDiscount ? [{ name: "disc", label: "Item discount (Rs.)", kind: "money" as const }] : []), ...(src.wholesale_cents ? [{ name: "wholesale", label: `Wholesale price ${amount(src.wholesale_cents)}`, kind: "switch" as const, hint: "Needs approval" }] : [])]} data={{ qty: line.qty, custom: line.custom, disc: line.disc || null, wholesale: line.level === "wholesale" }}
    onSubmit={async (v) => { if (!v.qty) throw new Error("Enter a quantity."); if (!weigh && v.qty % 1000) throw new Error("This item is sold in whole units."); if (v.qty * (k?.units ?? 1) > p.stock_milli) throw new Error(`Only ${qtyText(p.stock_milli)} in stock.`); const unit = v.custom ?? (v.wholesale ? src.wholesale_cents : price) ?? 0; if (v.custom && src.mrp_cents && v.custom > src.mrp_cents) throw new Error("The price cannot be above MRP."); if ((v.disc ?? 0) > lineGross(unit, v.qty)) throw new Error("The discount is more than the item."); onSave({ ...line, qty: v.qty, custom: v.custom || null, disc: v.disc ?? 0, level: v.wholesale ? "wholesale" : "retail" }); }} />;
}
function Held({ onClose, onResume, busy }: { onClose: () => void; onResume: (c: Partial<Cart>) => void; busy: boolean }) {
  const { data, loading } = useApi<Any[]>("/held"), [b, setB] = useState("");
  return <Modal open onClose={onClose} title="Held bills" description={busy ? "Finish or hold the current bill before resuming another." : undefined}>{loading ? <div className="skeleton h-24" /> : !data?.length ? <Empty title="No held bills" /> : <ul className="divide-y divide-line">{data.map((h) => <li key={h.id} className="flex items-center justify-between gap-3 py-3"><span><b>{h.label}</b><span className="block text-sm text-soft">{h.user_name}, {when(h.created_at)}</span></span><Button size="sm" className="min-h-11" busy={b === h.id} disabled={busy} onClick={async () => { setB(h.id); try { await api(`/held/${h.id}`, { method: "DELETE" }); onResume(JSON.parse(h.cart)); } catch (e) { toast.error((e as ApiError).message); setB(""); } }}>Resume</Button></li>)}</ul>}</Modal>;
}
function CustomerPick({ onClose, onPick }: { onClose: () => void; onPick: (c: Any) => void }) {
  const [q, setQ] = useState(""), d = useDebounced(q.trim()), { data, loading } = useApi<Any[]>(d.length > 1 ? `/customers?q=${encodeURIComponent(d)}` : null), [add, setAdd] = useState(false);
  if (add) return <FormDialog title="Register a customer" fields={[{ name: "mobile", label: "Mobile number", kind: "tel", required: true }, { name: "name", label: "Name", required: true }, { name: "birthday", label: "Birthday", kind: "date" }, { name: "pin", label: "6-digit PIN", kind: "password", hint: "Chosen by the customer, to see points online" }]} data={/\d{6}/.test(q) ? { mobile: q } : { name: q }} submit="Register" onClose={onClose} onSubmit={async (v) => onPick(await api("/customers", { body: v }))} />;
  return <Modal open onClose={onClose} title="Find a customer"><Field label="Mobile number or name">{(id) => <Input id={id} value={q} onChange={(e) => setQ(e.target.value)} inputMode="tel" autoFocus />}</Field><ul className="mt-3 divide-y divide-line">{data?.map((c) => <li key={c.id}><button type="button" onClick={() => onPick(c)} className="flex min-h-14 w-full items-center justify-between gap-3 text-left hover:bg-sunk"><span><b>{c.name}</b><span className="num block text-sm text-soft">{c.mobile}</span></span><Badge tone="good">{c.points_balance} pts</Badge></button></li>)}</ul>{!loading && data?.length === 0 && <p className="py-4 text-soft">No customer found.</p>}<Button variant="outline" className="mt-3 w-full" onClick={() => setAdd(true)}><UserPlus className="size-4" />Register a new customer</Button></Modal>;
}
function Checkout({ cart, total, rule, onClose, onDone, onSent, onRefresh }: { cart: Cart; total: number; rule: Any; onClose: () => void; onDone: (s: Any) => void; onSent: (v: boolean) => void; onRefresh: () => Promise<void> }) {
  const [points, setPoints] = useState(""), [split, setSplit] = useState(false), [method, setMethod] = useState<string>("cash"), [recv, setRecv] = useState(""), [ref, setRef] = useState(""), [parts, setParts] = useState<Record<string, string>>({}), [busy, setBusy] = useState(false), [err, setErr] = useState(""), { withApproval, dialog } = useApproval();
  const cust = cart.customer, canPts = cust && rule.approved && rule.redeem_cents_per_point, maxPts = canPts ? Math.min(cust.points_balance, Math.floor((total * rule.max_redeem_pct) / 100 / rule.redeem_cents_per_point)) : 0;
  const pts = Math.min(maxPts, Math.max(0, parseInt(points, 10) || 0)), due = total - pts * (rule.redeem_cents_per_point ?? 0), received = parseCents(recv);
  const splitVals = METHODS.map(([m]) => [m, parseCents(parts[m]) ?? 0] as const), splitSum = splitVals.reduce((a, [, v]) => a + v, 0), left = due - splitSum;
  const cashPart = split ? splitVals[0][1] : method === "cash" ? due : 0, change = received != null ? received - cashPart : 0;
  const quick = [...new Set([due, ...[10000, 50000, 100000, 200000, 500000].map((n) => Math.ceil(due / n) * n)])].filter((v) => v >= due).slice(0, 5);
  const submit = async () => {
    setErr("");
    if (split && left !== 0) return setErr(left > 0 ? `${money(left)} still to be paid.` : `${money(-left)} too much entered.`);
    if (cashPart && received != null && received < cashPart) return setErr("Cash received is less than the amount due.");
    if ((split ? parts.credit && parseCents(parts.credit) : method === "credit") && !cust) return setErr("Add a customer before selling on credit.");
    const payments = due === 0 ? [] : split ? splitVals.filter(([, v]) => v > 0).map(([m, v]) => ({ method: m, amount_cents: v, reference: m === "cash" || m === "credit" ? null : ref })) : [{ method, amount_cents: due, reference: ref }];
    setBusy(true); onSent(true);
    try {
      const r = await withApproval((approval) => api("/sales", { body: { idempotency_key: cart.key, items: cart.lines.map((l) => ({ product_id: l.pid, pack_id: l.pack, qty_milli: l.qty, price_level: l.level, custom_price_cents: l.custom, discount_cents: l.disc })), bill_discount_cents: cart.disc, customer_id: cust?.id ?? null, points_redeem: pts, payments, cash_received_cents: cashPart ? (received ?? cashPart) : null, expected_total_cents: total, approval } }));
      onDone(r);
    } catch (e) {
      const x = e as ApiError;
      // Only a lost connection or server fault leaves the outcome unknown; every other answer means nothing was saved.
      const unknown = x.code === "NETWORK" || x.status >= 500;
      onSent(unknown || x.code === "IDEMPOTENCY_MISMATCH");
      setErr(unknown ? "No confirmation from the server. Press Confirm again: the same bill cannot be saved twice." : x.code === "IDEMPOTENCY_MISMATCH" ? "This bill was already saved with different payment details. Check Sales before starting again." : x.message);
      if (["TOTAL_CHANGED", "OUT_OF_STOCK", "PRODUCT_INACTIVE", "NO_PRICE"].includes(x.code)) void onRefresh();
      setBusy(false);
    }
  };
  return <><Modal open onClose={onClose} title="Payment" footer={<Button size="lg" variant="accent" className="min-h-15 w-full justify-between text-xl" busy={busy} onClick={submit}><span>Confirm</span><span className="num">{money(due)}</span></Button>}>
    <div className="grid gap-4">{err && <Notice tone="bad">{err}</Notice>}<p className="text-center"><span className="text-soft">Amount due</span><span className="num block text-4xl font-bold">{money(due)}</span></p>
      {canPts && maxPts >= Math.max(1, rule.min_redeem_points) && <Field label={`Use points (up to ${maxPts})`} hint={pts > 0 ? `${money(pts * rule.redeem_cents_per_point)} off this bill` : `Balance ${cust.points_balance}`}>{(id, d) => <div className="flex gap-2"><Input id={id} aria-describedby={d} inputMode="numeric" value={points} onChange={(e) => setPoints(e.target.value.replace(/\D/g, ""))} /><Button variant="outline" onClick={() => setPoints(String(maxPts))}>Use all</Button></div>}</Field>}
      {!split && <div role="radiogroup" aria-label="Payment method" className="grid grid-cols-4 gap-2">{METHODS.map(([m, l, I]) => <button key={m} type="button" role="radio" aria-checked={method === m} onClick={() => setMethod(m)} className={cn("grid min-h-18 place-content-center justify-items-center gap-1 rounded-xl border-2 border-line text-sm font-semibold", method === m && "border-brand bg-brand-soft text-brand")}><I className="size-5" />{l}</button>)}</div>}
      <Switch label="Split between payment methods" checked={split} onChange={setSplit} />
      {split && <div className="grid grid-cols-2 gap-3">{METHODS.map(([m, l]) => <Field key={m} label={l}>{(id) => <Input id={id} inputMode="decimal" value={parts[m] ?? ""} onChange={(e) => setParts({ ...parts, [m]: e.target.value })} onFocus={() => { if (!parts[m] && left > 0) setParts({ ...parts, [m]: String(left / 100) }); }} />}</Field>)}<p className="num col-span-2 font-semibold" role="status">{left === 0 ? "Payments match the bill" : left > 0 ? `${money(left)} left` : `${money(-left)} over`}</p></div>}
      {cashPart > 0 && <><Field label="Cash received">{(id) => <Input id={id} inputMode="decimal" value={recv} placeholder={amount(cashPart)} onChange={(e) => setRecv(e.target.value)} className="text-lg" />}</Field>{!split && <div className="flex flex-wrap gap-2">{quick.map((v) => <Button key={v} variant="outline" size="sm" className="num min-h-11" onClick={() => setRecv(String(v / 100))}>{amount(v)}</Button>)}</div>}{received != null && change >= 0 && <p className="flex items-baseline justify-between rounded-lg bg-brand-soft px-4 py-3 text-brand"><span className="font-semibold">Change</span><span className="num text-2xl font-bold">{money(change)}</span></p>}</>}
      {(split ? !!(parseCents(parts.card) || parseCents(parts.bank_transfer)) : ["card", "bank_transfer"].includes(method)) && <Field label="Slip or transfer reference (optional)">{(id) => <Input id={id} value={ref} maxLength={80} onChange={(e) => setRef(e.target.value)} />}</Field>}
      {method === "credit" && !split && cust && <p className="text-soft">{cust.name} owes {money(cust.credit_balance_cents)} of a {money(cust.credit_limit_cents)} limit.</p>}</div></Modal>{dialog}</>;
}
