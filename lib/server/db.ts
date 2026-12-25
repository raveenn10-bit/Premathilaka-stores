import { env } from "cloudflare:workers";

export interface Bindings {
  DB: D1Database;
  MEDIA?: R2Bucket;
  SETUP_TOKEN?: string;
  PAYGO_API_KEY?: string;
  PAYGO_WEBHOOK_SECRET?: string;
  PAYGO_MODE?: string;
  API_LIMIT?: RateLimit;
  SIGN_LIMIT?: RateLimit;
}
export const bindings = () => env as unknown as Bindings;

type P = string | number | null | undefined | boolean;
const clean = (p: P[]) => p.map((v) => (v === undefined ? null : typeof v === "boolean" ? Number(v) : v));

export const stmt = (sql: string, ...p: P[]) => bindings().DB.prepare(sql).bind(...clean(p));
// Rows are described by the calling query.
// oxlint-disable-next-line typescript/no-explicit-any
export type Row = Record<string, any>;
export const all = async <T = Row>(sql: string, ...p: P[]) => (await stmt(sql, ...p).all<T>()).results;
export const first = <T = Row>(sql: string, ...p: P[]) => stmt(sql, ...p).first<T>();
export const run = (sql: string, ...p: P[]) => stmt(sql, ...p).run();
/** D1 runs a batch as one transaction: any failed statement rolls back all of it. */
export const tx = (list: (D1PreparedStatement | null | undefined | false)[]) =>
  bindings().DB.batch(list.filter(Boolean) as D1PreparedStatement[]);

/** Bulk insert through json_each: one statement however many rows, so bills stay inside D1's per-request query limits. */
export function insertMany(table: string, rows: Row[]) {
  if (!rows.length) return null;
  const cols = Object.keys(rows[0]);
  const data = JSON.stringify(rows.map((r) => cols.map((c) => (r[c] === undefined ? null : typeof r[c] === "boolean" ? Number(r[c]) : r[c]))));
  return stmt(
    `INSERT INTO ${table} (${cols.join(",")}) SELECT ${cols.map((_, i) => `json_extract(value,'$[${i}]')`).join(",")} FROM json_each(?) ORDER BY key`,
    data,
  );
}
export const insert = (table: string, r: Row) => {
  const cols = Object.keys(r);
  return stmt(`INSERT INTO ${table} (${cols.join(",")}) VALUES (${cols.map(() => "?").join(",")})`, ...cols.map((c) => r[c]));
};
export const update = (table: string, id: string, r: Row) => {
  const cols = Object.keys(r);
  return stmt(`UPDATE ${table} SET ${cols.map((c) => `${c}=?`).join(",")} WHERE id=?`, ...cols.map((c) => r[c]), id);
};

export const uid = () => crypto.randomUUID();
export const now = () => new Date().toISOString();
/** Trading day in Sri Lanka (UTC+5:30, no daylight saving). */
export const today = (d = new Date()) => new Date(d.getTime() + 330 * 60000).toISOString().slice(0, 10);
export const addDays = (day: string, n: number) => new Date(Date.parse(day) + n * 864e5).toISOString().slice(0, 10);

export async function setting<T = Row>(key: string): Promise<T> {
  const r = await first<{ value: string }>("SELECT value FROM settings WHERE key=?", key);
  return (r ? JSON.parse(r.value) : {}) as T;
}

/** Two statements: bump the counter, then read it inside the same batch with docNo(). */
export const bump = (branchId: string, kind: string) =>
  stmt("INSERT INTO doc_counters (branch_id,kind,n) VALUES (?,?,1) ON CONFLICT (branch_id,kind) DO UPDATE SET n=n+1", branchId, kind);
/** Inserts a row whose number column comes from the counter bumped earlier in the same batch. */
export function insertNumbered(table: string, col: string, prefix: string, branchId: string, kind: string, r: Row) {
  const cols = Object.keys(r);
  return stmt(
    `INSERT INTO ${table} (${col},${cols.join(",")}) SELECT ? || printf('%06d', n), ${cols.map(() => "?").join(",")} FROM doc_counters WHERE branch_id=? AND kind=?`,
    prefix, ...cols.map((c) => r[c]), branchId, kind,
  );
}
export const leaveState = (entity: string, id: string, from: string, to: string, userId?: string) =>
  insert("state_events", { entity, entity_id: id, from_state: from, to_state: to, at: now(), user_id: userId ?? null });
