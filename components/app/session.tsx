"use client";
import { MotionConfig } from "motion/react";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { Toaster } from "sonner";
import { Notice } from "@/components/ui";
import { LockScreen } from "./pin";
import { api, setApiBranch, type ApiError } from "@/lib/client";

export interface Me { user: { id: string; name: string; username: string; role_id: string; role_name: string; rank: number; permissions: string[]; must_change_password: number; has_pin: boolean }; branches: { id: string; code: string; name: string }[]; business: Record<string, string | null>; receipt: ReceiptSettings; tax: { enabled: boolean; label: string; registration_no: string }; demo?: boolean }
export interface ReceiptSettings { size: "58mm" | "80mm" | "A4"; language: "en" | "si" | "both"; tagline?: string; footer: string; footer_si: string; show_loyalty: boolean; show_logo: boolean; show_discounts: boolean; show_payments: boolean }
interface S extends Me { branch: string; setBranch: (b: string) => void; can: (p: string) => boolean; theme: string; toggleTheme: () => void; refresh: () => Promise<void>; online: boolean; lock: () => Promise<void> }
const LOCK_AFTER = 10 * 6e4;
const Ctx = createContext<S | null>(null);
export const useSession = () => useContext(Ctx)!;
const store = { get: (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* storage unavailable */ } } };

export function AppProvider({ children, single }: { children: ReactNode; single?: boolean }) {
  const [me, setMe] = useState<Me | null>(null), [err, setErr] = useState(""), [branch, setB] = useState(""), [theme, setTheme] = useState("light"), [online, setOnline] = useState(true), [shut, setShut] = useState<string | null>(null), router = useRouter();
  const refresh = useCallback(async () => {
    try {
      const m = await api<Me>("/auth/me");
      if (m.user.must_change_password) return router.replace("/login?change=1");
      const saved = store.get("ps-branch") ?? "", ok = saved === "all" ? !single && m.branches.length > 1 : m.branches.some((b) => b.id === saved), b = ok ? saved : !single && m.branches.length > 1 ? "all" : (m.branches[0]?.id ?? "");
      setApiBranch(b); setB(b); setMe(m); setShut(null);
    } catch (e) { if ((e as ApiError).status === 423) setShut((e as ApiError).detail?.name ?? ""); else if ((e as ApiError).status === 401) router.replace(`/login?next=${encodeURIComponent(location.pathname)}`); else setErr((e as ApiError).message); }
  }, [router, single]);
  useEffect(() => { void refresh(); setTheme(store.get("ps-theme") ?? "light"); const f = () => setOnline(navigator.onLine); f(); addEventListener("online", f); addEventListener("offline", f); return () => { removeEventListener("online", f); removeEventListener("offline", f); }; }, [refresh]);
  useEffect(() => { document.documentElement.dataset.theme = theme; return () => { delete document.documentElement.dataset.theme; }; }, [theme]);
  // Any screen that is told "locked" by the server shows the PIN pad. The bill on the till is kept on the device.
  const hasPin = !!me?.user.has_pin, who = me?.user.name ?? "";
  const lock = useCallback(async () => { await api("/auth/lock", { method: "POST" }); setShut(who); }, [who]);
  useEffect(() => { const f = () => setShut((x) => x ?? who); addEventListener("ps-locked", f); return () => removeEventListener("ps-locked", f); }, [who]);
  useEffect(() => {
    if (!hasPin || shut !== null) return;
    // Tabs share the time of the last touch, so using one keeps the others open.
    let last = 0; const touch = () => { const n = Date.now(); if (n - last > 5e3) { last = n; store.set("ps-active", String(n)); } };
    const check = () => { if (document.visibilityState === "visible" && navigator.onLine && Date.now() - Math.max(last, Number(store.get("ps-active") ?? 0)) > LOCK_AFTER) void lock().catch(() => {}); };
    touch(); const id = setInterval(check, 15e3), on = ["pointerdown", "keydown", "wheel"] as const; on.forEach((e) => addEventListener(e, touch, { passive: true })); document.addEventListener("visibilitychange", check);
    return () => { clearInterval(id); on.forEach((e) => removeEventListener(e, touch)); document.removeEventListener("visibilitychange", check); };
  }, [hasPin, shut, lock]);
  const v = useMemo<S | null>(() => me && { ...me, branch, theme, online, refresh, lock, setBranch: (b) => { setApiBranch(b); store.set("ps-branch", b); setB(b); }, can: (p) => me.user.permissions.includes("*") || me.user.permissions.includes(p), toggleTheme: () => { const n = theme === "dark" ? "light" : "dark"; store.set("ps-theme", n); setTheme(n); } }, [me, branch, theme, online, refresh, lock]);
  const [entered, setEntered] = useState(false), reopen = useCallback(() => { setEntered(true); void refresh(); }, [refresh]);
  if (shut !== null) return <LockScreen name={shut} onOpen={reopen} />;
  if (err) return <div className="mx-auto max-w-md p-6"><Notice tone="bad">{err}</Notice></div>;
  if (!v) return <div className="desk grid min-h-dvh content-start gap-4 bg-frame p-5 [&>*]:opacity-15" aria-busy="true" aria-label="Loading"><div className="skeleton h-14" /><div className="skeleton h-40" /><div className="skeleton h-72" /></div>;
  if (!v.branches.length) return <div className="mx-auto max-w-md p-6"><Notice>Your account is not assigned to a branch. Ask the owner to add one.</Notice></div>;
  return <MotionConfig reducedMotion="user"><Ctx value={v}>{children}{entered && <div aria-hidden="true" className="auth-veil" onAnimationEnd={() => setEntered(false)} />}<Toaster position="top-center" theme={theme as "light"} richColors closeButton /></Ctx></MotionConfig>;
}
