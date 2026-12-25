"use client";
import { ArrowRight, CircleAlert, Eye, EyeOff, LoaderCircle, LockKeyhole, UserRound } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useId, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { AuthScreen, sweep } from "./auth-screen";
import { PinPad } from "./pin";
import { Button, Field, Input, Notice } from "@/components/ui";
import { api, type ApiError } from "@/lib/client";

const Frame = ({ title, children }: { title: string; children: ReactNode }) => <div className="desk grid min-h-dvh grid-rows-[auto_1fr] bg-frame lg:grid-cols-[1fr_1.1fr] lg:grid-rows-1"><div className="flex items-center gap-4 p-6 pb-7 text-white lg:flex-col lg:items-start lg:justify-between lg:p-14"><img src="/images/logo-mark.webp" alt="" className="size-14 rounded-2xl bg-white object-contain p-1 lg:size-20" /><div><p className="text-xl font-bold tracking-tight lg:text-5xl lg:leading-tight">Premathilaka<br className="max-lg:hidden" /> Stores</p><p className="text-white/70 lg:mt-3 lg:text-lg">Till, stock and reports for every shop</p></div></div><main className="grid content-center rounded-t-3xl bg-paper px-6 py-10 lg:rounded-l-3xl lg:rounded-tr-none lg:px-20"><div className="w-full max-w-sm"><h1 className="mb-6 text-3xl font-bold">{title}</h1>{children}</div></main></div>;
function useSubmit(fn: (v: Record<string, string>) => Promise<void>) {
  const [busy, setBusy] = useState(false), [err, setErr] = useState(""), [n, setN] = useState(0);
  return { busy, msg: err, n, err: err && <Notice tone="bad">{err}</Notice>, submit: async (e: FormEvent<HTMLFormElement>) => { e.preventDefault(); const v = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>; setBusy(true); setErr(""); try { await fn(v); } catch (x) { setErr((x as ApiError).message); setN((k) => k + 1); } setBusy(false); } };
}
type Kind = "user" | "password";
/** One line per field: icon, label, input, and for passwords a button to look at what was typed. */
function Line({ label, name, kind, hint, auto, min, i }: { label: string; name: string; kind: Kind; hint?: string; auto: string; min?: number; i: number }) {
  const id = useId(), [see, setSee] = useState(false), secret = kind === "password", I = secret ? LockKeyhole : UserRound;
  return <div className="auth-item" style={{ "--i": i } as CSSProperties}><div className="auth-line flex items-end gap-3"><I aria-hidden="true" className="mb-3 size-5 shrink-0 text-brand" strokeWidth={2.2} /><div className="min-w-0 flex-1"><label htmlFor={id} className="block text-[13px] font-semibold text-soft">{label}</label><input id={id} name={name} type={secret && !see ? "password" : "text"} autoComplete={auto} autoCapitalize="none" autoCorrect="off" spellCheck={false} minLength={min} aria-describedby={hint ? `${id}-h` : undefined} required className="block h-11 w-full bg-transparent text-[17px] font-medium outline-none" /></div>
    {secret && <button type="button" aria-label={see ? "Hide password" : "Show password"} aria-pressed={see} onClick={() => setSee(!see)} className="grid size-11 shrink-0 place-items-center rounded-full text-soft transition-colors hover:bg-sunk hover:text-ink">{see ? <EyeOff className="size-5" /> : <Eye className="size-5" />}</button>}</div>{hint && <p id={`${id}-h`} className="mt-1.5 pl-8 text-sm text-soft">{hint}</p>}</div>;
}
const Go = ({ busy, children, i }: { busy: boolean; children: ReactNode; i: number }) => <div className="auth-item pt-2" style={{ "--i": i } as CSSProperties}><button type="submit" disabled={busy} aria-busy={busy} className="auth-go group relative flex min-h-14 w-full items-center justify-center gap-2 overflow-hidden rounded-2xl text-[17px] font-bold text-white">{busy ? <><LoaderCircle aria-hidden="true" className="size-5 animate-spin" />Please wait</> : <>{children}<ArrowRight aria-hidden="true" className="size-5 transition-transform duration-300 group-hover:translate-x-1" /></>}</button></div>;
const Bad = ({ children }: { children: ReactNode }) => <div role="alert" className="auth-bad flex items-start gap-2.5 rounded-xl bg-chili-soft px-4 py-3 font-semibold text-chili"><CircleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0" />{children}</div>;

export function Login() {
  const sp = useSearchParams(), [change, setChange] = useState(sp.get("change") === "1"), [cur, setCur] = useState(""), [offer, setOffer] = useState(""), [pin1, setPin1] = useState(""), [pinErr, setPinErr] = useState(""), [done, setDone] = useState(false);
  const go = async () => { const n = sp.get("next") ?? "/admin"; setDone(true); await sweep(); location.href = /^\/(admin|pos)(\/|$)/.test(n) ? n : "/admin"; };
  useEffect(() => { api("/auth/setup").then((r) => { if (r.needed) location.replace("/setup"); }).catch(() => {}); }, []);
  const a = useSubmit(async (v) => { const r = await api("/auth/login", { body: v }); if (r.must_change_password) { setCur(v.password); setChange(true); } else if (!r.has_pin) setOffer(v.password); else await go(); });
  const b = useSubmit(async (v) => { if (v.next !== v.again) throw new Error("The two passwords do not match."); await api("/auth/password", { body: { current: cur || v.current, next: v.next } }); setChange(false); setOffer(v.next); });
  const view = offer ? { scene: "pin" as const, step: "offer", title: "Set a quick PIN", sub: "Open this device with 4 digits next time" } : change ? { scene: "login" as const, step: "change", title: "Choose your password", sub: "Only you should know it" } : { scene: "login" as const, step: "sign", title: "Welcome back", sub: "Sign in to open the shop" };
  // One screen for every step, so the waves carry on moving from one to the next.
  return <AuthScreen {...view} leaving={done}>
    {offer ? <>{pinErr && <div className="mb-4"><Bad key={pinErr}>{pinErr}</Bad></div>}<PinPad done={done} label={pin1 ? "Type it again" : "New 4-digit PIN"} onPin={async (p) => { setPinErr(""); if (!pin1) { setPin1(p); return null; } if (p !== pin1) { setPin1(""); setPinErr("The two PINs are not the same. Start again."); return null; } try { await api("/auth/pin", { body: { password: offer, pin: p } }); await go(); return null; } catch (x) { setPin1(""); setPinErr((x as ApiError).message); return null; } }} /><button type="button" className="auth-item mx-auto mt-2 block min-h-11 px-4 font-semibold text-soft hover:text-ink" onClick={() => void go()}>Not now</button></>
      : change ? <form onSubmit={b.submit} className="grid gap-5">{b.msg && <Bad key={b.n}>{b.msg}</Bad>}{!cur && <Line i={0} label="Current password" name="current" kind="password" auto="current-password" />}<Line i={1} label="New password" hint="At least 10 characters" name="next" kind="password" auto="new-password" min={10} /><Line i={2} label="New password again" name="again" kind="password" auto="new-password" /><Go i={3} busy={b.busy}>Save password</Go></form>
        : <form onSubmit={a.submit} className="grid gap-5">{a.msg && <Bad key={a.n}>{a.msg}</Bad>}<Line i={0} label="Username" name="username" kind="user" auto="username" /><Line i={1} label="Password" name="password" kind="password" auto="current-password" /><Go i={2} busy={a.busy || done}>Sign in</Go></form>}
  </AuthScreen>;
}
export function Setup() {
  const [st, setSt] = useState<{ needed: boolean; configured: boolean } | null>(null);
  useEffect(() => { api("/auth/setup").then(setSt).catch(() => {}); }, []);
  const f = useSubmit(async (v) => { await api("/auth/setup", { body: v }); location.href = "/admin/settings"; });
  if (!st) return <Frame title="First-time setup"><div className="skeleton h-40" /></Frame>;
  if (!st.needed) return <Frame title="Setup is complete"><Button asChild size="lg"><a href="/login">Sign in</a></Button></Frame>;
  return <Frame title="Create the first administrator">{st.configured ? <form onSubmit={f.submit} className="grid gap-4">{f.err}<Field label="Setup token" hint="The SETUP_TOKEN secret set in Cloudflare">{(id) => <Input id={id} name="token" type="password" autoComplete="off" required />}</Field><Field label="Your name">{(id) => <Input id={id} name="name" autoComplete="name" required />}</Field><Field label="Username">{(id) => <Input id={id} name="username" autoComplete="username" autoCapitalize="none" required />}</Field><Field label="Password" hint="At least 10 characters">{(id) => <Input id={id} name="password" type="password" autoComplete="new-password" minLength={10} required />}</Field><Button type="submit" size="lg" busy={f.busy}>Create administrator</Button></form> : <Notice>Set the SETUP_TOKEN secret (24 characters or more) in Cloudflare, then reload this page. See docs/DEPLOYMENT.md.</Notice>}</Frame>;
}
