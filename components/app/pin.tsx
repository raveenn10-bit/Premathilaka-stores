"use client";
import { Delete } from "lucide-react";
import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { AuthScreen, sweep } from "./auth-screen";
import { FormDialog } from "@/components/app/kit";
import { api, type ApiError } from "@/lib/client";
import { cn } from "@/lib/cn";
import { useSession } from "./session";

const buzz = (n: number | number[]) => { try { navigator.vibrate?.(n); } catch { /* not supported */ } };
/** Four dots and a number pad. It sends by itself on the fourth digit, and a keyboard works too. The digits themselves are never shown. */
export function PinPad({ label, onPin, done }: { label: string; onPin: (pin: string) => Promise<string | null>; done?: boolean }) {
  const [v, setV] = useState(""), [busy, setBusy] = useState(false), [err, setErr] = useState(""), [miss, setMiss] = useState(0), n4 = done ? 4 : v.length;
  const add = useCallback(async (k: string) => {
    if (busy || done) return;
    buzz(8);
    if (k === "x") return setV((s) => s.slice(0, -1));
    const n = v + k; if (n.length > 4) return; setErr(""); setV(n);
    if (n.length === 4) { setBusy(true); const e = await onPin(n); setBusy(false); setV(""); if (e) { setErr(e); setMiss((m) => m + 1); buzz([30, 50, 30]); } }
  }, [busy, done, onPin, v]);
  useEffect(() => { const f = (e: KeyboardEvent) => { if (e.ctrlKey || e.metaKey || e.altKey) return; if (/^\d$/.test(e.key)) { e.preventDefault(); void add(e.key); } else if (e.key === "Backspace") void add("x"); }; addEventListener("keydown", f); return () => removeEventListener("keydown", f); }, [add]);
  return <div className="grid justify-items-center"><p className="auth-item text-[17px] font-semibold">{label}</p>
    <div role="status" aria-label={`${v.length} of 4 digits`} className={cn("mt-4 flex h-5 items-center gap-5", err && "pin-no", busy && "pin-wait", done && "pin-ok")} key={miss}>{[0, 1, 2, 3].map((i) => <span key={i} style={{ "--i": i } as CSSProperties} className={cn("pin-dot size-4 rounded-full border-2 transition-[background-color,border-color,scale] duration-200", err ? "border-chili" : i < n4 ? "scale-115 border-brand bg-brand" : "border-soft/50")} />)}</div>
    <p role="alert" className="mt-2 min-h-6 text-center text-[15px] font-semibold text-chili">{err}</p>
    <div className="mt-1.5 grid grid-cols-3 gap-x-[clamp(14px,5vw,24px)] gap-y-[clamp(8px,1.5dvh,14px)]">{["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "x"].map((k, i) => k ? <button key={k} type="button" aria-disabled={busy} aria-label={k === "x" ? "Delete" : k} onClick={() => void add(k)} style={{ "--i": i } as CSSProperties} className={cn("auth-key num grid size-[clamp(48px,8.6dvh,76px)] touch-manipulation select-none place-items-center rounded-full text-[27px] font-semibold", k === "x" ? "text-soft" : "bg-sunk")}>{k === "x" ? <Delete className="size-6" /> : k}</button> : <span key="gap" />)}</div></div>;
}
export function LockScreen({ name, onOpen }: { name: string; onOpen: () => void }) {
  const [done, setDone] = useState(false);
  const send = useCallback(async (pin: string) => {
    try { await api("/auth/unlock", { body: { pin } }); setDone(true); await sweep(); onOpen(); return null; }
    catch (x) { const e = x as ApiError; if (e.status === 401) { setTimeout(() => leave(), 1400); } return e.message; }
  }, [onOpen]);
  return <AuthScreen scene="pin" step="lock" quick leaving={done} mark={name.slice(0, 1).toUpperCase() || undefined} title={name || "Locked"} sub="This screen is locked"><PinPad label="Enter your PIN" onPin={send} done={done} />
    <button type="button" className="auth-item mx-auto mt-2 block min-h-11 px-3 font-semibold text-soft underline decoration-line decoration-2 underline-offset-4 hover:text-ink" onClick={async () => { await api("/auth/logout", { method: "POST" }).catch(() => {}); leave(); }}>Use password or change user</button></AuthScreen>;
}
const leave = () => { location.href = `/login?next=${encodeURIComponent(location.pathname)}`; };
export function PinDialog({ onClose }: { onClose: () => void }) {
  const s = useSession(), has = s.user.has_pin;
  return <FormDialog title={has ? "Change your quick PIN" : "Set a quick PIN"} description="4 digits that open this app again on a device where you signed in with your password." onClose={onClose}
    fields={[...(has ? [{ name: "off", label: "Turn the PIN off", kind: "switch" as const }] : []), { name: "pin", label: "New 4-digit PIN", kind: "password", required: true, show: (v) => !v.off }, { name: "again", label: "Type it again", kind: "password", required: true, show: (v) => !v.off }, { name: "password", label: "Your password", kind: "password", required: true }]}
    onSubmit={async (v) => { if (!v.off) { if (!/^\d{4}$/.test(v.pin)) throw new Error("The PIN must be 4 digits."); if (v.pin !== v.again) throw new Error("The two PINs are not the same."); } await api("/auth/pin", { body: { password: v.password, pin: v.off ? null : v.pin } }); await s.refresh(); }} />;
}
