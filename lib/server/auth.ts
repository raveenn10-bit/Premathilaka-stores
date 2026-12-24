import { all, first, now, run, stmt, tx, type Row } from "./db";
import { AppError } from "./error";

const enc = new TextEncoder();
const b64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b as ArrayBuffer)));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const ITERATIONS = 100_000; // the ceiling Workers' WebCrypto accepts for PBKDF2

async function derive(secret: string, salt: Uint8Array, iterations: number) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), "PBKDF2", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations }, key, 256));
}
export async function hashSecret(secret: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2$${ITERATIONS}$${b64(salt)}$${b64(await derive(secret, salt, ITERATIONS))}`;
}
export function sameBytes(a: Uint8Array, b: Uint8Array) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}
const DUMMY = `pbkdf2$${ITERATIONS}$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=`;
/** Always does the full derivation, so response time does not reveal whether an account exists. */
export async function verifySecret(secret: string, stored: string | null | undefined) {
  const [, it, salt, hash] = (stored ?? DUMMY).split("$");
  const ok = sameBytes(await derive(secret, unb64(salt), Number(it)), unb64(hash));
  return ok && !!stored;
}
export async function sha256(text: string) {
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(text)))].map((x) => x.toString(16).padStart(2, "0")).join("");
}
export const randomToken = (bytes = 32) =>
  b64(crypto.getRandomValues(new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

export async function rateLimit(key: string, max: number, windowSec: number) {
  const t = Math.floor(Date.now() / 1000);
  const r = await first<{ count: number; reset_at: number }>(
    `INSERT INTO rate_limits (key,count,reset_at) VALUES (?1,1,?2)
     ON CONFLICT (key) DO UPDATE SET count = CASE WHEN reset_at <= ?3 THEN 1 ELSE count+1 END, reset_at = CASE WHEN reset_at <= ?3 THEN ?2 ELSE reset_at END
     RETURNING count, reset_at`, key, t + windowSec, t);
  if (r && r.count > max) throw new AppError(429, "RATE_LIMITED", `Too many attempts. Try again in ${Math.max(1, Math.ceil((r.reset_at - t) / 60))} min.`);
}
export const clearLimit = (key: string) => run("DELETE FROM rate_limits WHERE key=?", key);

export interface User {
  id: string; username: string; name: string; role_id: string; role_name: string; rank: number; permissions: string[]; branches: string[]; must_change_password: number;
}
export const can = (u: Pick<User, "permissions">, perm: string) => u.permissions.includes("*") || u.permissions.includes(perm);

const SESSION_HOURS = 12, IDLE_MINUTES = 120;
export const STAFF_COOKIE = "ps_staff", CUSTOMER_COOKIE = "ps_customer";
export const cookie = (name: string, value: string, maxAge: number, secure: boolean) =>
  `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure ? "; Secure" : ""}`;
export const readCookie = (h: Headers, name: string) =>
  h.get("cookie")?.split(/;\s*/).find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1) ?? null;

export async function createSession(userId: string, h: Headers) {
  const token = randomToken();
  await tx([
    stmt("DELETE FROM sessions WHERE expires_at < ?", now()),
    stmt("INSERT INTO sessions (token_hash,user_id,created_at,last_seen_at,expires_at,ip,user_agent) VALUES (?,?,?,?,?,?,?)",
      await sha256(token), userId, now(), now(), new Date(Date.now() + SESSION_HOURS * 36e5).toISOString(), h.get("cf-connecting-ip"), h.get("user-agent")?.slice(0, 200)),
    stmt("UPDATE users SET last_login_at=? WHERE id=?", now(), userId),
  ]);
  return { token, maxAge: SESSION_HOURS * 3600 };
}

const USER_SQL = `SELECT u.id,u.username,u.name,u.role_id,u.must_change_password,r.name role_name,r.rank,r.permissions,
  (SELECT json_group_array(b.id) FROM branches b WHERE b.is_active=1 AND (instr(r.permissions,'"*"')>0 OR EXISTS (SELECT 1 FROM user_branches ub WHERE ub.user_id=u.id AND ub.branch_id=b.id))) branches`;
export const toUser = (r: Row): User => ({
  id: r.id, username: r.username, name: r.name, role_id: r.role_id, role_name: r.role_name, rank: r.rank, must_change_password: r.must_change_password,
  permissions: JSON.parse(r.permissions), branches: JSON.parse(r.branches),
});
export async function sessionUser(h: Headers): Promise<User | null> {
  const token = readCookie(h, STAFF_COOKIE);
  if (!token) return null;
  const hash = await sha256(token);
  const r = await first(`${USER_SQL}, s.last_seen_at FROM sessions s JOIN users u ON u.id=s.user_id JOIN roles r ON r.id=u.role_id
    WHERE s.token_hash=? AND s.expires_at>? AND s.last_seen_at>? AND u.is_active=1`, hash, now(), new Date(Date.now() - IDLE_MINUTES * 6e4).toISOString());
  if (!r) return null;
  if (Date.now() - Date.parse(r.last_seen_at) > 3e5) await run("UPDATE sessions SET last_seen_at=? WHERE token_hash=?", now(), hash);
  return toUser(r);
}
export async function checkPassword(username: string, password: string): Promise<User | null> {
  const r = await first(`${USER_SQL}, u.password_hash FROM users u JOIN roles r ON r.id=u.role_id WHERE u.username=? AND u.is_active=1`, username);
  return (await verifySecret(password, r?.password_hash)) && r ? toUser(r) : null;
}

export async function sessionCustomer(h: Headers) {
  const token = readCookie(h, CUSTOMER_COOKIE);
  if (!token) return null;
  return first(`SELECT c.id,c.customer_no,c.name,c.mobile FROM customer_sessions s JOIN customers c ON c.id=s.customer_id WHERE s.token_hash=? AND s.expires_at>? AND c.is_active=1`, await sha256(token), now());
}
export const rolesList = () => all("SELECT id,name,rank FROM roles ORDER BY rank DESC, name");
