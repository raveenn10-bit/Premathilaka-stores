import { sameBytes } from "../auth";
import { bindings } from "../db";
import { AppError } from "../error";

/**
 * Pay&Go adapter.
 *
 * Confirmed from https://paygo.lk/developers/docs (read December 2026): base URL, bearer key, Idempotency-Key header and webhook signature.
 * The public docs name the bill-collection operations but do not print their paths or field names, so none are guessed here.
 * To go live: obtain the API reference from the Pay&Go console, implement `operations` below, then set PAYGO_MODE.
 */
export const PAYGO_BASE_URL = "https://paygo.lk/api/v1";

export interface BillerInfo { code: string; name: string; category: string }
export interface PaymentRequest { billerCode: string; account: string; amountCents: number; idempotencyKey: string }
export interface PaymentResult { providerRef: string; status: "pending" | "completed" | "failed"; message?: string }
export interface BillProvider {
  listBillers(): Promise<BillerInfo[]>;
  validateAccount(billerCode: string, account: string): Promise<{ valid: boolean; name?: string; dueCents?: number }>;
  pay(r: PaymentRequest): Promise<PaymentResult>;
  status(providerRef: string): Promise<PaymentResult>;
  balance(): Promise<{ cents: number }>;
}

/** Null until the operations are written against the approved API reference. While null, nothing can execute a payment. */
export const operations: ((call: typeof paygoCall) => BillProvider) | null = null;

export function paygoState() {
  const e = bindings(), key = e.PAYGO_API_KEY ?? "";
  const keyMode = key.startsWith("pg_test_") ? "sandbox" : key ? "live" : null;
  const wanted = e.PAYGO_MODE === "live" || e.PAYGO_MODE === "sandbox" ? e.PAYGO_MODE : "off";
  const missing = [!key && "PAYGO_API_KEY", !e.PAYGO_WEBHOOK_SECRET && "PAYGO_WEBHOOK_SECRET", !operations && "bill-payment operations from the Pay&Go API reference", wanted === "off" && "PAYGO_MODE", key && wanted !== "off" && keyMode !== wanted && "an API key that matches PAYGO_MODE"].filter(Boolean) as string[];
  return { mode: missing.length ? "off" : wanted, ready: missing.length === 0, missing, webhook: !!e.PAYGO_WEBHOOK_SECRET };
}
export function provider(): BillProvider {
  const s = paygoState();
  if (!s.ready || !operations) throw new AppError(503, "PROVIDER_OFF", "Pay&Go is not connected. Record the payment in manual mode.", { missing: s.missing });
  return (operations as (call: typeof paygoCall) => BillProvider)(paygoCall);
}

/** Transport for the documented conventions. A timeout is never treated as a failure: the payment may have gone through. */
export async function paygoCall<T>(method: "GET" | "POST", path: string, opts: { body?: unknown; idempotencyKey?: string } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(PAYGO_BASE_URL + path, {
      method, signal: AbortSignal.timeout(20_000),
      headers: { authorization: `Bearer ${bindings().PAYGO_API_KEY}`, "content-type": "application/json", ...(opts.idempotencyKey ? { "idempotency-key": opts.idempotencyKey } : {}) },
      ...(method === "POST" ? { body: JSON.stringify(opts.body ?? {}) } : {}),
    });
  } catch {
    throw new AppError(504, "PROVIDER_UNKNOWN", "Pay&Go did not answer. Keep this payment pending and check its status before trying again.");
  }
  if (!res.ok) throw new AppError(res.status >= 500 ? 504 : 502, res.status >= 500 ? "PROVIDER_UNKNOWN" : "PROVIDER_REJECTED", `Pay&Go returned an error (${res.status}).`);
  return res.json() as Promise<T>;
}

/** X-PayGo-Signature: t=<unix seconds>, v1=<hex HMAC-SHA256 of `${t}.${rawBody}`>; five-minute tolerance. */
export async function verifyPaygoSignature(raw: string, header: string | null, secret: string, nowSec = Math.floor(Date.now() / 1000)) {
  const parts = Object.fromEntries((header ?? "").split(",").map((p) => p.trim().split("=", 2)));
  if (!/^\d+$/.test(parts.t ?? "") || !/^[0-9a-f]{64}$/i.test(parts.v1 ?? "") || Math.abs(nowSec - Number(parts.t)) > 300) return false;
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(`${parts.t}.${raw}`)));
  return sameBytes(mac, Uint8Array.from(parts.v1.match(/../g)!, (h: string) => parseInt(h, 16)));
}
