"use client";
import { useState, type ReactNode } from "react";
import { Button, Field, Input, Notice } from "@/components/ui";
import { api, useApi, when, type ApiError } from "@/lib/client";
import { money } from "@/lib/money";
import type { Text } from "@/lib/site-text";

export function Account({ t, card }: { t: Text; card: ReactNode }) {
  const { data: me, loading } = useApi("/customer/me"), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  if (loading && !me) return <div className="wrap mt-10 grid gap-4"><div className="skeleton h-40" /><div className="skeleton h-64" /></div>;
  if (!me) return <form className="wrap mt-10 grid gap-10 lg:grid-cols-2" onSubmit={async (e) => { e.preventDefault(); const f = new FormData(e.currentTarget); setBusy(true); setErr(""); try { await api("/customer/login", { body: { mobile: f.get("mobile"), pin: f.get("pin") } }); location.reload(); } catch (x) { setErr((x as ApiError).message); } setBusy(false); }}>
    <div className="grid max-w-md gap-4"><p className="text-lg text-soft">{t.signInBody}</p>{err && <Notice tone="bad">{err}</Notice>}<Field label={t.mobile}>{(id) => <Input id={id} name="mobile" type="tel" autoComplete="tel" inputMode="tel" required />}</Field><Field label={t.pin}>{(id) => <Input id={id} name="pin" type="password" inputMode="numeric" autoComplete="current-password" pattern="\d{6}" maxLength={6} required />}</Field><Button type="submit" size="lg" busy={busy}>{t.signIn}</Button></div><div className="grid justify-items-start gap-4">{card}<p className="text-soft">{t.how1}</p></div></form>;
  return <div className="wrap mt-10 grid gap-12 lg:grid-cols-[1fr_1.4fr]">
    <section className="self-start">{card}{me.tier && <p className="mt-5 text-lg font-bold">{me.tier}</p>}{me.point_value_cents && me.points > 0 && <p className="mt-3 text-lg">{t.worth} {money(me.points * me.point_value_cents)}</p>}<Button variant="ghost" className="-ml-4 mt-3 underline" onClick={async () => { await api("/customer/logout", { method: "POST" }); location.reload(); }}>{t.signOut}</Button><ChangePin t={t} /></section>
    <div className="grid gap-10"><section id="purchases" className="scroll-mt-40"><h2 className="display text-3xl">{t.purchases}</h2>{me.purchases.length ? <ul className="mt-3 border-t border-line">{me.purchases.map((p: { invoice_no: string; public_token: string; at: string; total_cents: number; branch_name: string }) => <li key={p.invoice_no} className="border-b border-line"><a href={`/r/${p.public_token}`} className="flex min-h-14 items-center justify-between gap-3 py-2 hover:underline"><span><b>{p.invoice_no}</b><span className="block text-sm text-soft">{when(p.at)} · {p.branch_name}</span></span><b className="num">{money(p.total_cents)}</b></a></li>)}</ul> : <p className="mt-3 text-soft">{t.nothingYet}</p>}</section>
      <section><h2 className="display text-3xl">{t.history}</h2>{me.ledger.length ? <ul className="mt-3 border-t border-line">{me.ledger.map((l: { at: string; points: number; expires_on: string | null }, i: number) => <li key={i} className="flex justify-between gap-3 border-b border-line py-3"><span className="text-soft">{when(l.at)}{l.expires_on && l.points > 0 && <span className="block text-sm">{t.expires} {l.expires_on}</span>}</span><b className="num">{l.points > 0 ? "+" : ""}{l.points}</b></li>)}</ul> : <p className="mt-3 text-soft">{t.nothingYet}</p>}</section></div></div>;
}

function ChangePin({ t }: { t: Text }) {
  const [open, setOpen] = useState(false), [msg, setMsg] = useState<{ bad?: string; ok?: boolean }>({}), [busy, setBusy] = useState(false);
  const pin = (name: string, label: string, auto: string) => <Field label={label}>{(id) => <Input id={id} name={name} type="password" inputMode="numeric" autoComplete={auto} pattern="\d{6}" maxLength={6} required />}</Field>;
  return <div className="mt-6 max-w-md border-t border-line pt-5">{msg.ok && <div role="status"><Notice tone="good">{t.pinSaved}</Notice></div>}
    {!open ? <Button variant="outline" className="mt-3" onClick={() => { setOpen(true); setMsg({}); }}>{t.pinChange}</Button> : <form className="grid gap-4" onSubmit={async (e) => {
      e.preventDefault(); const f = new FormData(e.currentTarget); if (f.get("pin") !== f.get("again")) return setMsg({ bad: t.pinDiffer });
      setBusy(true); setMsg({}); try { await api("/customer/pin", { body: { current: f.get("current"), pin: f.get("pin") } }); setOpen(false); setMsg({ ok: true }); } catch (x) { const r = x as ApiError; setMsg({ bad: { BAD_PIN: t.pinWrong, SAME_PIN: t.pinSame }[r.code as string] ?? r.message }); } setBusy(false); }}>
      <h2 className="text-xl font-bold">{t.pinChange}</h2>{msg.bad && <div role="alert"><Notice tone="bad">{msg.bad}</Notice></div>}{pin("current", t.pinNow, "current-password")}{pin("pin", t.pinNew, "new-password")}{pin("again", t.pinAgain, "new-password")}
      <div className="flex gap-2"><Button type="submit" busy={busy}>{t.pinSave}</Button><Button type="button" variant="ghost" onClick={() => { setOpen(false); setMsg({}); }}>{t.pinCancel}</Button></div></form>}</div>;
}
