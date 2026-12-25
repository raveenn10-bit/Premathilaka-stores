"use client";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { PinPad } from "./pin";
import { Button, Field, Input, Notice } from "@/components/ui";
import { api, type ApiError } from "@/lib/client";

const Frame = ({ title, children }: { title: string; children: ReactNode }) => <div className="desk grid min-h-dvh grid-rows-[auto_1fr] bg-frame lg:grid-cols-[1fr_1.1fr] lg:grid-rows-1"><div className="flex items-center gap-4 p-6 pb-7 text-white lg:flex-col lg:items-start lg:justify-between lg:p-14"><img src="/images/logo-mark.webp" alt="" className="size-14 rounded-2xl bg-white object-contain p-1 lg:size-20" /><div><p className="text-xl font-bold tracking-tight lg:text-5xl lg:leading-tight">Premathilaka<br className="max-lg:hidden" /> Stores</p><p className="text-white/70 lg:mt-3 lg:text-lg">Till, stock and reports for every shop</p></div></div><main className="grid content-center rounded-t-3xl bg-paper px-6 py-10 lg:rounded-l-3xl lg:rounded-tr-none lg:px-20"><div className="w-full max-w-sm"><h1 className="mb-6 text-3xl font-bold">{title}</h1>{children}</div></main></div>;
function useSubmit(fn: (v: Record<string, string>) => Promise<void>) {
  const [busy, setBusy] = useState(false), [err, setErr] = useState("");
  return { busy, err: err && <Notice tone="bad">{err}</Notice>, submit: async (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const v = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>; setBusy(true); setErr(""); try { await fn(v); } catch (x) { setErr((x as ApiError).message); } setBusy(false); } };
}
export function Login() {
  const sp = useSearchParams(), [change, setChange] = useState(sp.get("change") === "1"), [cur, setCur] = useState(""), [offer, setOffer] = useState(""), [pin1, setPin1] = useState(""), [pinErr, setPinErr] = useState("");
  const go = () => { const n = sp.get("next") ?? "/admin"; location.href = /^\/(admin|pos)(\/|$)/.test(n) ? n : "/admin"; };
  useEffect(() => { api("/auth/setup").then((r) => { if (r.needed) location.replace("/setup"); }).catch(() => {}); }, []);
  const a = useSubmit(async (v) => { const r = await api("/auth/login", { body: v }); if (r.must_change_password) { setCur(v.password); setChange(true); } else if (!r.has_pin) setOffer(v.password); else go(); });
  const b = useSubmit(async (v) => { if (v.next !== v.again) throw new Error("The two passwords do not match."); await api("/auth/password", { body: { current: cur || v.current, next: v.next } }); setChange(false); setOffer(v.next); });
  if (offer) return <Frame title="Set a quick PIN"><p className="mb-6 text-soft">Choose 4 digits. Next time, this device opens with the PIN instead of your password.</p>{pinErr && <div role="alert" className="mb-5"><Notice tone="bad">{pinErr}</Notice></div>}<PinPad key={pin1} label={pin1 ? "Type it again" : "New 4-digit PIN"} onPin={async (p) => { setPinErr(""); if (!pin1) { setPin1(p); return null; } if (p !== pin1) { setPin1(""); setPinErr("The two PINs are not the same. Start again."); return null; } try { await api("/auth/pin", { body: { password: offer, pin: p } }); go(); return null; } catch (x) { setPin1(""); setPinErr((x as ApiError).message); return null; } }} /><Button variant="ghost" className="mx-auto mt-4 flex" onClick={go}>Not now</Button></Frame>;
  if (change) return <Frame title="Choose your password"><form key="c" onSubmit={b.submit} className="grid gap-4">{b.err}{!cur && <Field label="Current password">{(id) => <Input id={id} name="current" type="password" autoComplete="current-password" required />}</Field>}<Field label="New password" hint="At least 10 characters">{(id) => <Input id={id} name="next" type="password" autoComplete="new-password" minLength={10} required />}</Field><Field label="New password again">{(id) => <Input id={id} name="again" type="password" autoComplete="new-password" required />}</Field><Button type="submit" size="lg" busy={b.busy}>Save password</Button></form></Frame>;
  return <Frame title="Staff sign in"><form key="l" onSubmit={a.submit} className="grid gap-4">{a.err}<Field label="Username">{(id) => <Input id={id} name="username" autoComplete="username" autoCapitalize="none" required />}</Field><Field label="Password">{(id) => <Input id={id} name="password" type="password" autoComplete="current-password" required />}</Field><Button type="submit" size="lg" busy={a.busy}>Sign in</Button></form></Frame>;
}
export function Setup() {
  const [st, setSt] = useState<{ needed: boolean; configured: boolean } | null>(null);
  useEffect(() => { api("/auth/setup").then(setSt).catch(() => {}); }, []);
  const f = useSubmit(async (v) => { await api("/auth/setup", { body: v }); location.href = "/admin/settings"; });
  if (!st) return <Frame title="First-time setup"><div className="skeleton h-40" /></Frame>;
  if (!st.needed) return <Frame title="Setup is complete"><Button asChild size="lg"><a href="/login">Sign in</a></Button></Frame>;
  return <Frame title="Create the first administrator">{st.configured ? <form onSubmit={f.submit} className="grid gap-4">{f.err}<Field label="Setup token" hint="The SETUP_TOKEN secret set in Cloudflare">{(id) => <Input id={id} name="token" type="password" autoComplete="off" required />}</Field><Field label="Your name">{(id) => <Input id={id} name="name" autoComplete="name" required />}</Field><Field label="Username">{(id) => <Input id={id} name="username" autoComplete="username" autoCapitalize="none" required />}</Field><Field label="Password" hint="At least 10 characters">{(id) => <Input id={id} name="password" type="password" autoComplete="new-password" minLength={10} required />}</Field><Button type="submit" size="lg" busy={f.busy}>Create administrator</Button></form> : <Notice>Set the SETUP_TOKEN secret (24 characters or more) in Cloudflare, then reload this page. See docs/DEPLOYMENT.md.</Notice>}</Frame>;
}
