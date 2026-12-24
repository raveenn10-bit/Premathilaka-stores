"use client";
import { ArrowLeftRight, BarChart3, Boxes, Building2, ClipboardList, FileInput, Globe, Home, LogOut, Megaphone, Menu, Moon, Package, Receipt, ScrollText, Settings, ShoppingCart, Sun, Tags, Truck, Users, UserCog, Wallet, WifiOff, X, Zap, Star } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Button } from "@/components/ui";
import { api } from "@/lib/client";
import { cn } from "@/lib/cn";
import { useSession } from "./session";

const NAV = [
  ["Sell", [["/pos", "Till", ShoppingCart, "pos.sell"], ["/admin/sales", "Sales & returns", Receipt, "pos.sell|sales.view"], ["/admin/services", "Bills & reload", Zap, "services.record|services.reconcile"], ["/admin/cash", "Cash drawer", Wallet, "cash.session|cash.view_all"], ["/admin/customers", "Customers", Users, "customers.manage"]]],
  ["Stock", [["/admin/products", "Products", Package, "products.view"], ["/admin/import", "Import", FileInput, "import.manage"], ["/admin/inventory", "Inventory", Boxes, "inventory.view"], ["/admin/transfers", "Transfers", ArrowLeftRight, "inventory.view|transfers.manage"], ["/admin/purchasing", "Purchasing", ClipboardList, "purchasing.manage|purchasing.view"], ["/admin/suppliers", "Suppliers", Truck, "purchasing.manage|purchasing.view"], ["/admin/labels", "Barcode labels", Tags, "products.manage"]]],
  ["Manage", [["/admin", "Dashboard", Home, "reports.view"], ["/admin/reports", "Reports", BarChart3, "reports.view"], ["/admin/expenses", "Expenses", ScrollText, "expenses.manage"], ["/admin/promotions", "Offers", Megaphone, "products.approve"], ["/admin/loyalty", "Loyalty rules", Star, "loyalty.configure"], ["/admin/website", "Website", Globe, "website.manage"], ["/admin/branches", "Branches", Building2, "branches.manage"], ["/admin/staff", "Staff", UserCog, "staff.manage"], ["/admin/settings", "Settings", Settings, "settings.manage"], ["/admin/audit", "Audit trail", ScrollText, "audit.view"]]],
] as const;

export function Shell({ children }: { children: ReactNode }) {
  const s = useSession(), path = usePathname(), [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  const ok = (p: string) => p.split("|").some(s.can);
  const nav = <nav aria-label="Main" className="grid gap-5 p-3">{NAV.map(([g, items]) => { const l = items.filter((i) => ok(i[3])); return l.length > 0 && <div key={g}><p className="px-3 pb-1 text-sm font-semibold text-soft">{g}</p>{l.map(([h, label, I]) => { const on = h === "/admin" ? path === h : path.startsWith(h); return <Link key={h} href={h} aria-current={on ? "page" : undefined} className={cn("flex min-h-11 items-center gap-3 rounded-lg px-3 text-[15px] font-medium hover:bg-sunk lg:min-h-10", on && "bg-brand-soft font-semibold text-brand")}><I className="size-[18px]" />{label}</Link>; })}</div>; })}</nav>;
  const tabs = ([["/admin", "Today", Home, "reports.view"], ["/pos", "Till", ShoppingCart, "pos.sell"], ["/admin/sales", "Sales", Receipt, "pos.sell|sales.view"], ["/admin/products", "Products", Package, "products.view"]] as const).filter((t) => ok(t[3]));
  return <div className="min-h-dvh lg:grid lg:grid-cols-[236px_1fr]">
    <aside className="hidden border-r border-line bg-card lg:block"><div className="sticky top-0 h-dvh overflow-y-auto"><p className="display px-6 pb-2 pt-5 text-2xl text-brand">{s.business.name}</p>{nav}</div></aside>
    <div className="min-w-0"><header className="sticky top-0 z-30 flex min-h-15 items-center gap-2 border-b border-line bg-card px-3 sm:px-5">
      <label className="mr-auto flex min-w-0 items-center gap-2"><span className="sr-only">Branch</span><select value={s.branch} onChange={(e) => s.setBranch(e.target.value)} className="min-h-11 max-w-[52vw] truncate rounded-lg border border-line bg-card px-3 pr-8 text-base font-semibold">{s.branches.length > 1 && <option value="all">All branches</option>}{s.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
      {!s.online && <span className="flex items-center gap-1.5 rounded bg-chili-soft px-2 py-1 text-sm font-semibold text-chili" role="status"><WifiOff className="size-4" />Offline</span>}
      <Button variant="ghost" size="icon" onClick={s.toggleTheme} aria-label={s.theme === "dark" ? "Use light theme" : "Use dark theme"}>{s.theme === "dark" ? <Sun className="size-5" /> : <Moon className="size-5" />}</Button>
      <span className="hidden text-right text-sm leading-tight sm:block"><b className="block">{s.user.name}</b><span className="text-soft">{s.user.role_name}</span></span>
      <Button variant="ghost" size="icon" aria-label="Sign out" onClick={async () => { await api("/auth/logout", { method: "POST" }); location.href = "/login"; }}><LogOut className="size-5" /></Button></header>
      <main key={path} className="page-in mx-auto max-w-[1400px] px-4 pb-28 pt-5 sm:px-6 lg:pb-12">{children}</main></div>
    <nav aria-label="Quick" className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-card pb-[env(safe-area-inset-bottom)] lg:hidden">{tabs.map(([h, l, I]) => { const on = h === "/admin" ? path === h : path.startsWith(h); return <Link key={h} href={h} aria-current={on ? "page" : undefined} className={cn("grid min-h-15 flex-1 place-content-center justify-items-center gap-0.5 text-xs font-semibold text-soft", on && "text-brand")}><I className="size-5" />{l}</Link>; })}<button type="button" onClick={() => setOpen(true)} className="grid min-h-15 flex-1 place-content-center justify-items-center gap-0.5 text-xs font-semibold text-soft"><Menu className="size-5" />More</button></nav>
    <AnimatePresence>{open && <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-40 bg-black/45 lg:hidden" onClick={() => setOpen(false)}><motion.div initial={{ x: "100%" }} animate={{ x: 0 }} exit={{ x: "100%" }} transition={{ duration: 0.22, ease: "easeOut" }} className="ml-auto h-full w-72 overflow-y-auto bg-card pb-10" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Menu"><div className="flex items-center justify-between p-3"><p className="pl-3 font-bold">{s.user.name}</p><Button variant="ghost" size="icon" aria-label="Close menu" onClick={() => setOpen(false)}><X /></Button></div>{nav}</motion.div></motion.div>}</AnimatePresence>
  </div>;
}
