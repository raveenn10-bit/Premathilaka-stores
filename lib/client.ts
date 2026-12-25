"use client";
import { useCallback, useEffect, useRef, useState } from "react";

export class ApiError extends Error {
  // oxlint-disable-next-line typescript/no-explicit-any
  constructor(public code: string, message: string, public status: number, public detail?: any) { super(message); }
}
let branch = "";
export const setApiBranch = (b: string) => { branch = b; };
export const getApiBranch = () => branch;

// Response shapes are owned by each screen.
// oxlint-disable-next-line typescript/no-explicit-any
export async function api<T = any>(path: string, opts: { method?: string; body?: unknown; blob?: Blob; branch?: string } = {}): Promise<T> {
  let r: Response;
  try {
    r = await fetch(`/api${path}`, {
      method: opts.method ?? (opts.body !== undefined || opts.blob ? "POST" : "GET"),
      headers: { ...(opts.body !== undefined ? { "content-type": "application/json" } : opts.blob ? { "content-type": opts.blob.type } : {}), ...((opts.branch ?? branch) ? { "x-branch-id": opts.branch ?? branch } : {}) },
      body: opts.blob ?? (opts.body === undefined ? undefined : JSON.stringify(opts.body)), signal: AbortSignal.timeout(30_000),
    });
  } catch { throw new ApiError("NETWORK", "No answer from the server. Check your connection.", 0); }
  const data = (await r.json().catch(() => null)) as { error?: { code: string; message: string; detail?: unknown } } | null;
  if (!r.ok) {
    const e = data?.error;
    if (r.status === 401 && e?.code === "SIGN_IN" && !path.startsWith("/customer") && !path.startsWith("/auth")) location.href = `/login?next=${encodeURIComponent(location.pathname)}`;
    if (r.status === 423 && typeof window !== "undefined") window.dispatchEvent(new Event("ps-locked"));
    throw new ApiError(e?.code ?? "SERVER_ERROR", e?.message ?? "Something went wrong.", r.status, e?.detail);
  }
  return data as T;
}
// oxlint-disable-next-line typescript/no-explicit-any
export function useApi<T = any>(path: string | null) {
  const [data, setData] = useState<T | null>(null), [error, setError] = useState<ApiError | null>(null), [loading, setLoading] = useState(!!path), seq = useRef(0);
  const reload = useCallback(async () => {
    if (!path) return;
    const n = ++seq.current;
    setLoading(true);
    try { const d = await api<T>(path); if (n === seq.current) { setData(d); setError(null); } }
    catch (e) { if (n === seq.current) setError(e as ApiError); }
    finally { if (n === seq.current) setLoading(false); }
  }, [path]);
  useEffect(() => { setData(null); void reload(); }, [reload]);
  return { data, error, loading, reload };
}
export const newKey = () => crypto.randomUUID();
export { mediaUrl as media } from "./identity";
export const localDay = (n = 0) => new Date(Date.now() + 330 * 6e4 + n * 864e5).toISOString().slice(0, 10);
export const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { timeZone: "Asia/Colombo", day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

export async function exportXlsx(name: string, sheets: { sheet: string; cols: string[]; rows: (string | number | null | undefined)[][] }[]) {
  const write = (await import("write-excel-file/browser")).default;
  const data = sheets.map((s) => ({ sheet: s.sheet.slice(0, 31), columns: s.cols.map((_, i) => ({ width: i ? 18 : 28 })), data: [s.cols.map((v) => ({ value: v, fontWeight: "bold" as const })), ...s.rows.map((r) => r.map((v) => (v == null || v === "" ? null : typeof v === "number" ? { value: v, type: Number } : { value: String(v), type: String })))] }));
  await write(data as Parameters<typeof write>[0] as never).toFile(`${name}.xlsx`);
}
