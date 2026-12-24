"use client";
import { Download, Search } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Button, Empty, Field, Input, Modal, Notice, Select, Switch, Textarea } from "@/components/ui";
import { api, exportXlsx, localDay, newKey, type ApiError } from "@/lib/client";
import { cn } from "@/lib/cn";
import { parseCents, parseE5, parseMilli } from "@/lib/money";
import { useSession } from "./session";

// Screens work with rows whose shape belongs to their own endpoint.
// oxlint-disable-next-line typescript/no-explicit-any
export type Any = Record<string, any>;
export const Page = ({ title, children, actions, intro }: { title: string; intro?: ReactNode; actions?: ReactNode; children: ReactNode }) => <><div className="mb-5 flex flex-wrap items-center justify-between gap-3"><div><h1 className="text-[26px] font-bold leading-tight tracking-tight sm:text-3xl">{title}</h1>{intro && <p className="mt-1 max-w-2xl text-soft">{intro}</p>}</div>{actions && <div className="flex flex-wrap gap-2">{actions}</div>}</div>{children}</>;
export const Panel = ({ title, children, className, actions }: { title?: string; children: ReactNode; className?: string; actions?: ReactNode }) => <section className={cn("rounded-2xl border border-line bg-card", className)}>{title && <div className="flex min-h-12 items-center justify-between gap-3 px-4 pt-2 sm:px-5"><h2 className="font-bold">{title}</h2>{actions}</div>}{children}</section>;
/** Counts up to a figure when it first appears or changes. What is left on screen is always the exact figure. */
export function CountUp({ v, fmt }: { v: number; fmt: (v: number) => string }) {
  const [n, setN] = useState(v), last = useRef(0);
  useEffect(() => { const from = last.current; last.current = v; if (from === v || matchMedia("(prefers-reduced-motion: reduce)").matches) return setN(v); const t0 = performance.now(); let id = 0; const f = (t: number) => { const p = Math.min(1, Math.max(0, (t - t0) / 900)); setN(p < 1 ? Math.round(from + (v - from) * (1 - (1 - p) ** 4)) : v); if (p < 1) id = requestAnimationFrame(f); }; id = requestAnimationFrame(f); const end = setTimeout(() => setN(v), 1100); return () => { cancelAnimationFrame(id); clearTimeout(end); }; }, [v]);
  return <><span aria-hidden="true">{fmt(n)}</span><span className="sr-only">{fmt(v)}</span></>;
}
export function Tabs({ value, onChange, items }: { value: string; onChange: (v: string) => void; items: [string, string][] }) { const id = useId(); return <div role="tablist" className="mb-4 flex w-fit max-w-full gap-1 overflow-x-auto rounded-xl bg-sunk p-1 [scrollbar-width:none]">{items.map(([v, l]) => <button key={v} type="button" role="tab" aria-selected={v === value} onClick={() => onChange(v)} className={cn("relative min-h-11 whitespace-nowrap rounded-lg px-4 font-semibold text-soft transition-colors hover:text-ink", v === value && "text-white hover:text-white dark:text-turmeric-ink")}>{v === value && <motion.span layoutId={id} transition={{ type: "spring", stiffness: 420, damping: 34 }} className="absolute inset-0 rounded-lg bg-frame dark:bg-turmeric" />}<span className="relative">{l}</span></button>)}</div>; }

export interface Col { key: string; label: string; render?: (r: Any) => ReactNode; value?: (r: Any) => string | number | null; right?: boolean; hide?: boolean }
export function DataTable({ rows, cols, onRow, search, name, empty, loading, error, selected, onSelect, filters, find = "" }: { find?: string; rows: Any[] | null; cols: Col[]; onRow?: (r: Any) => void; search?: string[]; name?: string; empty?: ReactNode; loading?: boolean; error?: ApiError | null; selected?: Set<string>; onSelect?: (s: Set<string>) => void; filters?: ReactNode }) {
  const [q, setQ] = useState(find), [n, setN] = useState(60);
  const list = useMemo(() => { const w = q.trim().toLowerCase().split(/\s+/).filter(Boolean); return !rows || !w.length || !search ? (rows ?? []) : rows.filter((r) => { const t = search.map((k) => r[k] ?? "").join(" ").toLowerCase(); return w.every((x) => t.includes(x)); }); }, [rows, q, search]);
  if (error) return <Notice tone="bad">{error.message}</Notice>;
  const vis = cols.filter((c) => !c.hide), all = !!onSelect && list.length > 0 && list.every((r) => selected!.has(r.id));
  return <Panel>{(search || name || filters) && <div className="flex flex-wrap items-center gap-2 border-b border-line p-3">{search && <div className="relative min-w-48 flex-1"><Search className="pointer-events-none absolute left-3 top-3 size-5 text-soft" /><Input type="search" aria-label="Search" placeholder="Search" value={q} onChange={(e) => { setQ(e.target.value); setN(60); }} className="pl-10" /></div>}{filters}{name && list.length > 0 && <Button variant="outline" onClick={() => exportXlsx(`${name}-${localDay()}`, [{ sheet: name, cols: vis.filter((c) => c.label).map((c) => c.label), rows: list.map((r) => vis.filter((c) => c.label).map((c) => (c.value ? c.value(r) : r[c.key]))) }]).catch(() => toast.error("The export could not be created."))}><Download className="size-4" />Excel</Button>}</div>}
    {loading && !rows ? <div className="grid gap-2 p-4">{[0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-11" />)}</div> : list.length === 0 ? (q ? <Empty title="No matches">Try a shorter word.</Empty> : (empty ?? <Empty title="Nothing here yet" />)) : <>
      <div className="overflow-x-auto rounded-b-2xl"><table className="w-full text-left text-[15px]"><thead><tr className="border-b border-line bg-sunk/60 text-sm text-soft">{onSelect && <th className="w-12 pl-4"><input type="checkbox" className="size-5 accent-[var(--brand)]" aria-label="Select all" checked={all} onChange={() => onSelect(all ? new Set() : new Set(list.map((r) => r.id)))} /></th>}{vis.map((c) => <th key={c.key} scope="col" className={cn("whitespace-nowrap px-4 py-2.5 font-semibold", c.right && "text-right")}>{c.label}</th>)}</tr></thead>
        <tbody>{list.slice(0, n).map((r, i) => <tr key={r.id ?? i} onClick={onRow ? () => onRow(r) : undefined} className={cn("border-b border-line last:border-0", onRow && "cursor-pointer hover:bg-sunk/60")}>{onSelect && <td className="pl-4" onClick={(e) => e.stopPropagation()}><input type="checkbox" className="size-5 accent-[var(--brand)]" aria-label={`Select ${r.name ?? r.id}`} checked={selected!.has(r.id)} onChange={() => { const s = new Set(selected); if (!s.delete(r.id)) s.add(r.id); onSelect(s); }} /></td>}{vis.map((c, j) => <td key={c.key} className={cn("px-4 py-3 align-middle", !j && "min-w-44", c.right && "num text-right")}>{onRow && j === 0 ? <button type="button" className="text-left font-semibold hover:underline" onClick={(e) => { e.stopPropagation(); onRow(r); }}>{c.render ? c.render(r) : r[c.key]}</button> : c.render ? c.render(r) : (r[c.key] ?? "—")}</td>)}</tr>)}</tbody></table></div>
      {list.length > n && <div className="border-t border-line p-3 text-center"><Button variant="ghost" onClick={() => setN(n + 200)}>Show more ({list.length - n})</Button></div>}</>}
  </Panel>;
}

type Kind = "text" | "area" | "money" | "e5" | "qty" | "int" | "date" | "select" | "switch" | "password" | "tel" | "multi";
export interface F { name: string; label: string; kind?: Kind; required?: boolean; hint?: ReactNode; options?: [string, string][]; full?: boolean; placeholder?: string; show?: (v: Any) => boolean }
const toText = (k: Kind | undefined, v: unknown) => (v == null ? "" : k === "money" ? String((v as number) / 100) : k === "e5" ? String((v as number) / 1e5) : k === "qty" ? String((v as number) / 1000) : String(v));
export function readForm(fields: F[], v: Any): { out: Any; errors: Record<string, string> } {
  const out: Any = {}, errors: Record<string, string> = {};
  for (const f of fields) {
    if (f.show && !f.show(v)) continue;
    const raw = v[f.name];
    if (f.kind === "switch") { out[f.name] = !!raw; continue; }
    if (f.kind === "multi") { out[f.name] = raw ?? []; continue; }
    const s = String(raw ?? "").trim();
    if (!s) { if (f.required) errors[f.name] = "Required"; out[f.name] = null; continue; }
    const num = f.kind === "money" ? parseCents(s) : f.kind === "e5" ? parseE5(s) : f.kind === "qty" ? parseMilli(s) : f.kind === "int" ? (/^\d+$/.test(s) ? Number(s) : null) : undefined;
    if (num === null) errors[f.name] = f.kind === "int" ? "Enter a whole number" : "Enter a number"; else out[f.name] = num === undefined ? s : num;
  }
  return { out, errors };
}
export const initial = (fields: F[], d: Any = {}) => Object.fromEntries(fields.map((f) => [f.name, f.kind === "switch" ? !!d[f.name] : f.kind === "multi" ? (d[f.name] ?? []) : toText(f.kind, d[f.name])]));
export function Fields({ fields, v, set, errors = {} }: { fields: F[]; v: Any; set: (v: Any) => void; errors?: Record<string, string> }) {
  const up = (k: string, x: unknown) => set({ ...v, [k]: x });
  return <div className="grid gap-4 sm:grid-cols-2">{fields.filter((f) => !f.show || f.show(v)).map((f) => f.kind === "switch" ? <div key={f.name} className="sm:col-span-2"><Switch label={f.label} hint={f.hint as string} checked={!!v[f.name]} onChange={(x) => up(f.name, x)} /></div>
    : f.kind === "multi" ? <fieldset key={f.name} className="sm:col-span-2"><legend className="text-sm font-semibold">{f.label}</legend>{f.options!.map(([o, l]) => <label key={o} className="flex min-h-11 items-center gap-3"><input type="checkbox" className="size-5 accent-[var(--brand)]" checked={v[f.name].includes(o)} onChange={(e) => up(f.name, e.target.checked ? [...v[f.name], o] : v[f.name].filter((x: string) => x !== o))} />{l}</label>)}</fieldset>
    : <Field key={f.name} label={f.required ? f.label : `${f.label} (optional)`} hint={f.hint} error={errors[f.name]} className={f.full || f.kind === "area" ? "sm:col-span-2" : ""}>{(id, d) => { const p = { id, "aria-describedby": d, "aria-invalid": !!errors[f.name] || undefined, value: v[f.name] ?? "", placeholder: f.placeholder, onChange: (e: { target: { value: string } }) => up(f.name, e.target.value) };
      return f.kind === "select" ? <Select {...p}><option value="">{f.required ? "Choose" : "None"}</option>{f.options!.map(([o, l]) => <option key={o} value={o}>{l}</option>)}</Select> : f.kind === "area" ? <Textarea {...p} /> : <Input {...p} type={f.kind === "date" ? "date" : f.kind === "password" ? "password" : f.kind === "tel" ? "tel" : "text"} autoComplete={f.kind === "password" ? "new-password" : "off"} inputMode={["money", "e5", "qty"].includes(f.kind ?? "") ? "decimal" : f.kind === "int" ? "numeric" : undefined} />; }}</Field>)}</div>;
}
export function FormDialog({ title, description, fields, data, onClose, onSubmit, submit = "Save", children }: { title: string; description?: string; fields: F[]; data?: Any; onClose: () => void; onSubmit: (v: Any) => Promise<unknown>; submit?: string; children?: (v: Any) => ReactNode }) {
  const [v, set] = useState<Any>(() => initial(fields, data)), [errors, setErrors] = useState<Record<string, string>>({}), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const go = async () => { const r = readForm(fields, v); setErrors(r.errors); if (Object.keys(r.errors).length) return; setBusy(true); setErr(""); try { await onSubmit(r.out); onClose(); } catch (e) { setErr((e as ApiError).message); setBusy(false); } };
  return <Modal open onClose={onClose} title={title} description={description} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button busy={busy} onClick={go}>{submit}</Button></>}><form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void go(); }}>{err && <Notice tone="bad">{err}</Notice>}<Fields fields={fields} v={v} set={set} errors={errors} />{children?.(v)}<button type="submit" hidden /></form></Modal>;
}
/** Keeps one key for one intended action, so a retry after a dropped connection cannot repeat it. */
export const useKey = () => { const [k] = useState(newKey); return k; };
export async function act(p: Promise<unknown>, ok: string) { try { await p; toast.success(ok); return true; } catch (e) { toast.error((e as ApiError).message); return false; } }
export function Confirm({ title, body, action, danger, onYes, onClose }: { title: string; body: string; action: string; danger?: boolean; onYes: () => Promise<unknown>; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  return <Modal open onClose={onClose} title={title} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant={danger ? "danger" : "primary"} busy={busy} onClick={async () => { setBusy(true); await onYes(); onClose(); }}>{action}</Button></>}><p>{body}</p></Modal>;
}
export function DateRange({ from, to, onChange }: { from: string; to: string; onChange: (f: string, t: string) => void }) {
  const t = localDay(), m = `${t.slice(0, 8)}01`, dow = (new Date(t).getUTCDay() + 6) % 7, pre: [string, string, string][] = [["Today", t, t], ["Yesterday", localDay(-1), localDay(-1)], ["This week", localDay(-dow), t], ["This month", m, t]];
  return <div className="flex flex-wrap items-center gap-2">{pre.map(([l, a, b]) => <Button key={l} size="sm" variant={a === from && b === to ? "primary" : "outline"} className="min-h-11" onClick={() => onChange(a, b)}>{l}</Button>)}<Input type="date" aria-label="From" className="w-40" value={from} max={to} onChange={(e) => e.target.value && onChange(e.target.value, to)} /><Input type="date" aria-label="To" className="w-40" value={to} min={from} onChange={(e) => e.target.value && onChange(from, e.target.value)} /></div>;
}
export function BranchNeeded({ children }: { children: ReactNode }) {
  const s = useSession();
  return s.branch === "all" ? <Panel><Empty title="Choose a branch" action={<div className="flex flex-wrap justify-center gap-2">{s.branches.map((b) => <Button key={b.id} variant="outline" onClick={() => s.setBranch(b.id)}>{b.name}</Button>)}</div>}>This is recorded separately for each branch.</Empty></Panel> : <>{children}</>;
}
export function ProductPicker({ products, onPick, label = "Add a product" }: { products: Any[] | null; onPick: (p: Any) => void; label?: string }) {
  const [q, setQ] = useState(""), box = useRef<HTMLInputElement>(null), w = q.trim().toLowerCase();
  const hits = !w || !products ? [] : products.filter((p) => p.barcode === q.trim() || [p.sku, p.name, p.name_si, p.brand, p.pack_size].join(" ").toLowerCase().includes(w)).slice(0, 8);
  const pick = (p: Any) => { onPick(p); setQ(""); box.current?.focus(); };
  return <div className="relative"><Field label={label}>{(id) => <Input id={id} ref={box} value={q} autoComplete="off" placeholder="Name, product ID or barcode" onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (hits[0]) pick(hits[0]); } }} />}</Field>{hits.length > 0 && <ul className="absolute inset-x-0 top-full z-20 mt-1 max-h-72 overflow-y-auto rounded-lg border border-line bg-card shadow-xl">{hits.map((p) => <li key={p.id}><button type="button" onClick={() => pick(p)} className="flex min-h-12 w-full items-center justify-between gap-3 px-3 py-2 text-left hover:bg-sunk"><span><b>{[p.brand, p.name].filter(Boolean).join(" ")}</b> <span className="text-soft">{p.pack_size}</span></span><span className="num text-sm text-soft">{p.sku}</span></button></li>)}</ul>}</div>;
}
/** Runs an action and, if the server wants a supervisor, asks one to sign for it and tries again. */
export function useApproval() {
  const [ask, setAsk] = useState<{ run: (a: Any) => Promise<unknown>; done: (v: unknown) => void; fail: (e: unknown) => void } | null>(null);
  const withApproval = async <T,>(run: (approval?: Any) => Promise<T>): Promise<T> => { try { return await run(); } catch (e) { if ((e as ApiError).code !== "APPROVAL_REQUIRED") throw e; return new Promise<T>((done, fail) => setAsk({ run, done: done as (v: unknown) => void, fail })); } };
  const dialog = ask && <FormDialog title="Supervisor approval" description="A supervisor signs in here for this one action." submit="Approve" fields={[{ name: "username", label: "Supervisor username", required: true, full: true }, { name: "password", label: "Password", kind: "password", required: true, full: true }]} onClose={() => { ask.fail(Object.assign(new Error("Not approved."), { code: "CANCELLED" })); setAsk(null); }} onSubmit={async (a) => { try { ask.done(await ask.run(a)); } catch (e) { if ((e as ApiError).code === "APPROVAL_DENIED") throw e; ask.fail(e); } }} />;
  return { withApproval, dialog };
}
export function useDebounced<T>(v: T, ms = 300) { const [d, set] = useState(v); useEffect(() => { const t = setTimeout(() => set(v), ms); return () => clearTimeout(t); }, [v, ms]); return d; }
export { api };
