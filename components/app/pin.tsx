"use client";
import { Delete, Lock } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { FormDialog } from "@/components/app/kit";
import { api, type ApiError } from "@/lib/client";
import { cn } from "@/lib/cn";
import { useSession } from "./session";

/** Four dots and a number pad. It sends by itself on the fourth digit, and a keyboard works too. */
export function PinPad({ label, onPin }: { label: string; onPin: (pin: string) => Promise<string | null> }) {
  const [v, setV] = useState(""), [busy, setBusy] = useState(false), [err, setErr] = useState("");
  const add = useCallback(async (k: string) => {
    if (busy) return;
    if (k === "x") return setV((s) => s.slice(0, -1));
    const n = v + k; if (n.length > 4) return; setErr(""); setV(n);
    if (n.length === 4) { setBusy(true); const e = await onPin(n); setBusy(false); setV(""); if (e) setErr(e); }
  }, [busy, onPin, v]);
  useEffect(() => { const f = (e: KeyboardEvent) => { if (e.ctrlKey || e.metaKey || e.altKey) return; if (/^\d$/.test(e.key)) { e.preventDefault(); void add(e.key); } else if (e.key === "Backspace") void add("x"); }; addEventListener("keydown", f); return () => removeEventListener("keydown", f); }, [add]);
  return <div className="grid justify-items-center gap-6"><p className="text-lg font-semibold">{label}</p>
    <div role="status" aria-label={`${v.length} of 4 digits`} className={cn("flex gap-4", err && "pin-no")} key={err}>{[0, 1, 2, 3].map((i) => <span key={i} className={cn("size-4 rounded-full border-2 border-brand transition-colors duration-100", i < v.length && "bg-brand")} />)}</div>
    <p role="alert" className="min-h-6 text-center font-semibold text-chili">{err}</p>
    <div className="grid grid-cols-3 gap-3">{["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "x"].map((k) => k ? <button key={k} type="button" disabled={busy} aria-label={k === "x" ? "Delete" : k} onClick={() => void add(k)} className="num grid size-18 place-items-center rounded-2xl border border-line bg-card text-2xl font-bold transition-transform duration-100 hover:bg-sunk active:scale-95 disabled:opacity-60">{k === "x" ? <Delete className="size-6" /> : k}</button> : <span key="gap" />)}</div></div>;
}
export function LockScreen({ name, onOpen }: { name: string; onOpen: () => void }) {
  const send = useCallback(async (pin: string) => {
    try { await api("/auth/unlock", { body: { pin } }); onOpen(); return null; }
    catch (x) { const e = x as ApiError; if (e.status === 401) { setTimeout(() => leave(), 1400); } return e.message; }
  }, [onOpen]);
  return <main className="desk grid min-h-dvh place-content-center justify-items-center gap-7 bg-paper p-5"><div className="grid justify-items-center gap-2 text-center"><span className="grid size-14 place-items-center rounded-2xl bg-frame text-turmeric"><Lock className="size-6" /></span><h1 className="text-2xl font-bold">{name || "Locked"}</h1></div><PinPad label="Enter your PIN" onPin={send} />
    <button type="button" className="min-h-11 px-3 font-semibold text-soft underline underline-offset-4" onClick={async () => { await api("/auth/logout", { method: "POST" }).catch(() => {}); leave(); }}>Use password or change user</button></main>;
}
const leave = () => { location.href = `/login?next=${encodeURIComponent(location.pathname)}`; };
export function PinDialog({ onClose }: { onClose: () => void }) {
  const s = useSession(), has = s.user.has_pin;
  return <FormDialog title={has ? "Change your quick PIN" : "Set a quick PIN"} description="4 digits that open this app again on a device where you signed in with your password." onClose={onClose}
    fields={[...(has ? [{ name: "off", label: "Turn the PIN off", kind: "switch" as const }] : []), { name: "pin", label: "New 4-digit PIN", kind: "password", required: true, show: (v) => !v.off }, { name: "again", label: "Type it again", kind: "password", required: true, show: (v) => !v.off }, { name: "password", label: "Your password", kind: "password", required: true }]}
    onSubmit={async (v) => { if (!v.off) { if (!/^\d{4}$/.test(v.pin)) throw new Error("The PIN must be 4 digits."); if (v.pin !== v.again) throw new Error("The two PINs are not the same."); } await api("/auth/pin", { body: { password: v.password, pin: v.off ? null : v.pin } }); await s.refresh(); }} />;
}
