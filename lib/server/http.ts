import { z } from "zod";
import { can, checkPassword, rateLimit, needUser, sessionCustomer, type User } from "./auth";
import { bindings, insert, now, type Row } from "./db";
import { AppError, translate } from "./error";

export interface Ctx<B = Row> {
  req: Request; url: URL; params: Record<string, string>; body: B; user: User; customer: Row; ip: string;
  /** The branch named by the request, checked against the signed-in user's branches. */
  branch: () => string;
  /** One permitted branch, or every permitted branch when none is named. Use for lists and reports. */
  branches: () => string[];
  q: (k: string) => string | null;
  audit: (action: string, entity?: string, id?: string, detail?: unknown, branch?: string | null) => D1PreparedStatement;
}
// Handlers and schemas vary per route; the wrapper only needs the common shape.
// oxlint-disable-next-line typescript/no-explicit-any
export interface Route { m: string; p: string; auth: "public" | "customer" | "staff" | (string & {}); body?: z.ZodType; h: (c: Ctx<any>) => Promise<unknown> }
export function route<S extends z.ZodType>(m: string, p: string, auth: Route["auth"], body: S, h: (c: Ctx<z.output<S>>) => Promise<unknown>): Route;
export function route(m: string, p: string, auth: Route["auth"], h: (c: Ctx) => Promise<unknown>): Route;
// oxlint-disable-next-line typescript/no-explicit-any
export function route(m: string, p: string, auth: Route["auth"], a: any, b?: any): Route {
  return b ? { m, p, auth, body: a, h: b } : { m, p, auth, h: a };
}

const noStore = { "cache-control": "no-store", "x-content-type-options": "nosniff", "x-robots-tag": "noindex", "cross-origin-resource-policy": "same-origin" };
const MAX_JSON = 5_000_000, SIGN = /^\/(auth\/(login|unlock|setup|password|pin)|customer\/(login|pin))$/;
export const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data ?? { ok: true }), { status, headers: { "content-type": "application/json; charset=utf-8", ...noStore, ...headers } });

function match(pattern: string, path: string) {
  const a = pattern.split("/"), b = path.split("/");
  if (a.length !== b.length) return null;
  const params: Record<string, string> = {};
  for (let i = 0; i < a.length; i++) {
    if (a[i][0] === ":") { try { params[a[i].slice(1)] = decodeURIComponent(b[i]); } catch { return null; } }
    else if (a[i] !== b[i]) return null;
  }
  return params;
}

export async function dispatch(req: Request, routes: Route[]): Promise<Response> {
  try {
    const url = new URL(req.url);
    const path = url.pathname.replace(/^\/api/, "") || "/";
    const from = req.headers.get("cf-connecting-ip") ?? "local", b = bindings();
    for (const gate of [b.API_LIMIT, req.method === "POST" && SIGN.test(path) ? b.SIGN_LIMIT : undefined]) if (gate && !(await gate.limit({ key: from })).success) throw new AppError(429, "RATE_LIMITED", "Too many requests. Wait a minute and try again.");
    let found: Route | undefined, params: Record<string, string> = {};
    for (const r of routes) {
      if (r.m !== req.method) continue;
      const p = match(r.p, path);
      if (p) { found = r; params = p; break; }
    }
    if (!found) throw new AppError(404, "NOT_FOUND", "Unknown endpoint.");

    const webhook = found.p.startsWith("/webhooks/");
    if (req.method !== "GET" && !webhook) {
      // Browsers always send Origin on cross-site writes; a mismatch is a forged request.
      const origin = req.headers.get("origin");
      if (origin && new URL(origin).host !== (req.headers.get("host") ?? url.host)) throw new AppError(403, "BAD_ORIGIN", "Request blocked.");
      if (!origin && req.headers.get("sec-fetch-site") === "cross-site") throw new AppError(403, "BAD_ORIGIN", "Request blocked.");
    }

    let user = null as unknown as User, customer = null as unknown as Row;
    if (found.auth === "customer") {
      const c = await sessionCustomer(req.headers);
      if (!c) throw new AppError(401, "SIGN_IN", "Please sign in.");
      customer = c;
    } else if (found.auth !== "public") {
      const u = await needUser(req.headers);
      if (u.must_change_password && !found.p.startsWith("/auth/")) throw new AppError(403, "CHANGE_PASSWORD", "Set a new password to continue.");
      if (found.auth !== "staff" && !found.auth.split("|").some((p) => can(u, p))) throw new AppError(403, "FORBIDDEN", "You don't have permission to do this.");
      user = u;
    }

    let body: unknown = {};
    if (found.body) {
      if (!req.headers.get("content-type")?.includes("application/json")) throw new AppError(415, "JSON_ONLY", "Send JSON.");
      if (Number(req.headers.get("content-length") ?? 0) > MAX_JSON) throw new AppError(413, "TOO_LARGE", "That is too much data for one request.");
      const text = await req.text();
      if (text.length > MAX_JSON) throw new AppError(413, "TOO_LARGE", "That is too much data for one request.");
      let sent: unknown = null; try { sent = JSON.parse(text); } catch { /* refused by the schema */ }
      const parsed = found.body.safeParse(sent);
      if (!parsed.success) {
        const i = parsed.error.issues[0];
        throw new AppError(422, "INVALID", `${i.path.length ? `${i.path.join(".")}: ` : ""}${i.message}`, parsed.error.issues.map((x) => ({ path: x.path.join("."), message: x.message })));
      }
      body = parsed.data;
    }
    const ip = from;
    const named = () => req.headers.get("x-branch-id") || url.searchParams.get("branch");
    const allowed = (b: string) => { if (!user.branches.includes(b)) throw new AppError(403, "BRANCH_FORBIDDEN", "You don't have access to this branch."); return b; };
    const out = await found.h({
      req, url, params, body: body as Row, user, customer, ip, q: (k) => url.searchParams.get(k),
      branch: () => { const b = named(); if (!b || b === "all") throw new AppError(422, "BRANCH_REQUIRED", "Choose a branch first."); return allowed(b); },
      branches: () => { const b = url.searchParams.get("branch") || req.headers.get("x-branch-id"); return b && b !== "all" ? [allowed(b)] : user.branches; },
      audit: (action, entity, id, detail, branch) => insert("audit_logs", {
        at: now(), user_id: user?.id ?? null, user_name: user?.name ?? null, branch_id: branch ?? null, action, entity: entity ?? null, entity_id: id ?? null,
        detail: detail === undefined ? null : JSON.stringify(detail).slice(0, 4000), ip }),
    });
    return out instanceof Response ? out : json(out);
  } catch (e) {
    const t = translate(e);
    if (t) return json({ error: { code: t.code, message: t.message, detail: t.detail } }, t.status);
    console.error("api_error", req.method, new URL(req.url).pathname, e instanceof Error ? e.stack : e);
    return json({ error: { code: "SERVER_ERROR", message: "Something went wrong. Nothing was saved." } }, 500);
  }
}

export const approvalSchema = z.object({ username: z.string().min(1), password: z.string().min(1) }).optional();
/** Passes if the user holds the permission, otherwise needs a supervisor of the same branch to sign for this one action. */
export async function authorise(c: Ctx, perm: string, branch: string, approval: z.output<typeof approvalSchema>): Promise<string | null> {
  if (can(c.user, perm)) return null;
  if (!approval) throw new AppError(403, "APPROVAL_REQUIRED", "A supervisor must approve this.", { permission: perm });
  await rateLimit(`approve:${c.user.id}`, 8, 900);
  const s = await checkPassword(approval.username, approval.password);
  if (!s || !can(s, perm) || !s.branches.includes(branch)) throw new AppError(403, "APPROVAL_DENIED", "Supervisor approval was not accepted.", { permission: perm });
  return s.id;
}

export const zId = z.string().min(1).max(64);
export const zCents = z.number().int().min(0).max(1e12);
export const zMilli = z.number().int().min(1).max(1e10);
export const zDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD").refine((s) => !Number.isNaN(Date.parse(s)) && new Date(s).toISOString().startsWith(s), "Not a real date");
export const zKey = z.string().min(16).max(80);
export const zText = (max = 300) => z.string().trim().max(max);
export const zOpt = (max = 300) => z.string().trim().max(max).nullish().transform((v) => v || null);
export const marks = (n: number) => Array(n).fill("?").join(",");
/** Accepts true/false and the 0/1 that SQLite returns, so a record read from the API can be sent straight back. */
export const zBool = z.union([z.boolean(), z.literal(0), z.literal(1)]).transform(Boolean);
