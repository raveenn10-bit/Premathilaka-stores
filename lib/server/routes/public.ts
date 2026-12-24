import { z } from "zod";
import { cookie, CUSTOMER_COOKIE, clearLimit, hashSecret, randomToken, rateLimit, readCookie, sha256, verifySecret } from "../auth";
import { all, first, insert, now, run, stmt, today, tx } from "../db";
import { AppError, notFound } from "../error";
import { json, route } from "../http";
import { customerView, loyaltyRule, normalMobile } from "./loyalty";

// Every public query names its columns. Cost, supplier, stock counts and unapproved prices are never selected.
const IN_STOCK = (branch: string) => `EXISTS (SELECT 1 FROM stock_lots l JOIN branches b ON b.id=l.branch_id AND b.is_active=1 WHERE l.source<>'demo' AND l.product_id=p.id AND l.qty_milli>0 AND (l.expiry IS NULL OR l.expiry>=?1) AND (${branch}='' OR l.branch_id=${branch}))`;
const OFFER = "FROM promotions x WHERE x.product_id=p.id AND x.is_approved=1 AND x.show_on_web=1 AND x.branch_id IS NULL AND x.price_cents<p.retail_cents AND x.starts_on<=?1 AND x.ends_on>=?1";
export const PUBLIC_PRODUCT = (branch = "''") => `p.id,p.slug,p.name,p.name_si,p.brand,p.pack_size,p.uom,p.description,p.description_si,p.is_featured,c.name category_name,c.name_si category_name_si,c.slug category_slug,
  CASE WHEN p.show_price_on_web=1 THEN p.retail_cents END price_cents,
  CASE WHEN p.show_price_on_web=1 THEN (SELECT MIN(price_cents) ${OFFER}) END offer_cents,
  CASE WHEN p.show_price_on_web=1 THEN (SELECT MIN(ends_on) ${OFFER}) END offer_ends, CASE WHEN ${IN_STOCK(branch)} THEN 1 WHEN EXISTS (SELECT 1 FROM stock_lots l WHERE l.source<>'demo' AND l.product_id=p.id) THEN 0 END in_stock,
  (SELECT r2_key FROM product_images i WHERE i.product_id=p.id AND i.status='approved' ORDER BY is_primary DESC LIMIT 1) image`;
const FROM = "FROM products p LEFT JOIN categories c ON c.id=p.category_id WHERE p.show_on_web=1 AND p.is_active=1 AND p.status='approved'";

export interface ShopProduct { id: string; slug: string; name: string; name_si: string | null; brand: string | null; pack_size: string | null; uom: string; description: string | null; description_si: string | null; is_featured: number; category_name: string | null; category_name_si: string | null; category_slug: string | null; price_cents: number | null; offer_cents: number | null; offer_ends: string | null; in_stock: 0 | 1 | null; image: string | null }
export interface ShopQuery { q?: string; category?: string; brand?: string; offers?: boolean; featured?: boolean; stocked?: boolean; popular?: boolean; branch?: string; ids?: string[]; not?: string[]; sort?: string; limit?: number; page?: number; count?: boolean }

export async function shopProducts(o: ShopQuery = {}) {
  const words = (o.q ?? "").replace(/[%_]/g, "").trim().split(/\s+/).filter(Boolean).slice(0, 5), limit = Math.min(o.limit ?? 24, 60), off = Math.max(0, (o.page ?? 1) - 1) * limit;
  // Popularity is the number of bills an item appeared on in 90 days. Only the order is public, never the count.
  const sold = "(SELECT COUNT(DISTINCT si.sale_id) FROM sale_items si JOIN sales s ON s.id=si.sale_id WHERE si.product_id=p.id AND s.id NOT LIKE 'demo-%' AND s.business_date>=date(?1,'-90 day'))";
  const order = o.sort === "price" ? "price_cents IS NULL,COALESCE(offer_cents,price_cents),p.name" : o.sort === "price-desc" ? "COALESCE(offer_cents,price_cents) DESC,p.name" : o.sort === "name" ? "p.name" : o.popular || o.sort === "popular" ? `${sold} DESC,p.name` : "p.approved_at DESC,p.name";
  const where = `${FROM} AND NOT EXISTS (SELECT 1 FROM json_each(?2) w WHERE NOT (p.name LIKE '%'||w.value||'%' OR COALESCE(p.name_si,'') LIKE '%'||w.value||'%' OR COALESCE(p.brand,'') LIKE '%'||w.value||'%' OR COALESCE(p.pack_size,'') LIKE '%'||w.value||'%' OR COALESCE(c.name,'') LIKE '%'||w.value||'%' OR COALESCE(c.name_si,'') LIKE '%'||w.value||'%'))
    AND (?3='' OR c.slug=?3 OR c.parent_id=(SELECT id FROM categories WHERE slug=?3)) AND (?4='' OR p.brand=?4) AND (?5=0 OR p.is_featured=1) AND (?6=0 OR (p.show_price_on_web=1 AND EXISTS (SELECT 1 ${OFFER})))
    AND ?7 IS NOT NULL AND (?8 IS NULL OR p.id IN (SELECT value FROM json_each(?8))) AND (?9 IS NULL OR p.id NOT IN (SELECT value FROM json_each(?9)))${o.stocked ? ` AND ${IN_STOCK("?7")}` : ""}${o.popular ? ` AND ${sold}>0` : ""}`;
  const args = [today(), JSON.stringify(words), o.category ?? "", o.brand ?? "", o.featured ? 1 : 0, o.offers ? 1 : 0, o.branch ?? "", o.ids ? JSON.stringify(o.ids) : null, o.not?.length ? JSON.stringify(o.not) : null] as const;
  const [items, n] = await Promise.all([all<ShopProduct>(`SELECT ${PUBLIC_PRODUCT("?7")} ${where} ORDER BY ${order} LIMIT ${limit} OFFSET ${off}`, ...args), o.count === false ? null : first<{ n: number }>(`SELECT COUNT(*) n ${where}`, ...args)]);
  return { items, total: n?.n ?? items.length, pages: Math.ceil((n?.n ?? items.length) / limit) };
}
export const shopProduct = (slug: string) => first<ShopProduct>(`SELECT ${PUBLIC_PRODUCT()} ${FROM} AND p.slug=?2`, today(), slug);
export const shopImages = (id: string) => all<{ r2_key: string }>("SELECT r2_key FROM product_images WHERE product_id=? AND status='approved' ORDER BY is_primary DESC,created_at LIMIT 8", id);
/** 1 in stock, 0 sold out, null never counted, per published branch. Quantities stay private. */
export const shopAvailability = (id: string) => all<{ id: string; name: string; in_stock: 0 | 1 | null }>("SELECT b.id,b.name,CASE WHEN EXISTS (SELECT 1 FROM stock_lots l WHERE l.source<>'demo' AND l.branch_id=b.id AND l.product_id=?1 AND l.qty_milli>0 AND (l.expiry IS NULL OR l.expiry>=?2)) THEN 1 WHEN EXISTS (SELECT 1 FROM stock_lots l WHERE l.source<>'demo' AND l.product_id=?1) THEN 0 END in_stock FROM branches b WHERE b.is_active=1 AND b.show_on_web=1 ORDER BY b.code", id, today());
export interface ShopCategory { slug: string; name: string; name_si: string | null; icon: string | null; n: number }
export const shopCategories = () => all<ShopCategory>("SELECT c.slug,c.name,c.name_si,c.icon,(SELECT COUNT(*) FROM products p WHERE p.category_id=c.id AND p.show_on_web=1 AND p.is_active=1 AND p.status='approved') n FROM categories c WHERE c.is_active=1 AND c.parent_id IS NULL ORDER BY c.sort,c.name");
export const shopBrands = () => all<{ brand: string }>("SELECT DISTINCT brand FROM products WHERE brand IS NOT NULL AND show_on_web=1 AND is_active=1 AND status='approved' ORDER BY brand");
export const shopBranches = () => all<{ id: string; name: string; address: string; phone: string | null; whatsapp: string | null; hours: string | null; map_url: string | null }>("SELECT id,name,address,phone,whatsapp,hours,map_url FROM branches WHERE is_active=1 AND show_on_web=1 ORDER BY code");
/** Photographed goods that have no confirmed selling price yet. Name, brand, pack and photo only: never a price, cost or stock. */
export interface Showcase { id: string; name: string; name_si: string | null; brand: string | null; pack_size: string | null; category_slug: string; image: string }
// The invoice did not say what these are, so their photos are guesses. They wait for the owner to name them.
const UNNAMED = JSON.stringify([84, 85, 86, 87, 100, 202, 203, 206, 207, 208, 215, 216, 218].map((n) => `PREM-${String(n).padStart(4, "0")}`));
export const shopShowcase = (o: { q?: string; category?: string; brand?: string; per?: number } = {}) => all<Showcase>(`SELECT id,name,name_si,brand,pack_size,category_slug,image FROM (SELECT p.id,p.sku,p.name,p.name_si,p.brand,p.pack_size,c.slug category_slug,c.sort csort,i.r2_key image,ROW_NUMBER() OVER (PARTITION BY c.id ORDER BY p.sku) k
  FROM products p JOIN categories c ON c.id=p.category_id AND c.is_active=1 JOIN product_images i ON i.product_id=p.id AND i.status='approved' AND i.is_primary=1
  WHERE p.is_active=0 AND p.status='unverified' AND p.name NOT LIKE '%unclear%' AND p.sku NOT IN (SELECT value FROM json_each(?1)) AND (?2='' OR p.name LIKE '%'||?2||'%' OR COALESCE(p.brand,'') LIKE '%'||?2||'%' OR c.name LIKE '%'||?2||'%' OR COALESCE(c.name_si,'') LIKE '%'||?2||'%') AND (?3='' OR c.slug=?3) AND (?4='' OR p.brand=?4)) WHERE k<=?5 ORDER BY csort,sku`,
  UNNAMED, (o.q ?? "").replace(/[%_]/g, "").trim().slice(0, 60), o.category ?? "", o.brand ?? "", o.per ?? 60);
/** Keeps public, non-personal results for a few seconds so a busy home page does not repeat the same queries. */
const kept = new Map<string, { at: number; v: unknown }>();
export async function brief<T>(key: string, get: () => Promise<T>, ms = 20_000): Promise<T> {
  const h = kept.get(key);
  if (h && Date.now() - h.at < ms) return h.v as T;
  const v = await get(); if (kept.size > 200) kept.clear(); kept.set(key, { at: Date.now(), v }); return v;
}
export interface ShopBanner { id: string; placement: string; tone: "light" | "cream" | "dark"; title: string; title_si: string | null; body: string | null; body_si: string | null; cta: string | null; cta_si: string | null; link: string | null; r2_key: string | null; mobile_key: string | null; word: string | null }
export const shopBanners = () => all<ShopBanner>("SELECT id,placement,tone,title,title_si,body,body_si,cta,cta_si,link,r2_key,mobile_key,word FROM banners WHERE is_approved=1 AND (starts_on IS NULL OR starts_on<=?1) AND (ends_on IS NULL OR ends_on>=?1) ORDER BY sort,created_at DESC LIMIT 40", today());
export const shopBillers = () => all<{ name: string; category: string }>("SELECT name,category FROM billers WHERE is_active=1 AND show_on_web=1 ORDER BY category,name");

const DAYS = 14;
export const publicRoutes = [
  route("GET", "/public/products", "public", (c) => shopProducts({ q: c.q("q")?.slice(0, 60), category: c.q("category") ?? "", brand: c.q("brand") ?? "", offers: c.q("offers") === "1", ids: c.q("ids")?.split(",").slice(0, 40), sort: c.q("sort") ?? "", page: Number(c.q("page")) || 1 })),
  route("GET", "/public/suggest", "public", async (c) => {
    const q = (c.q("q") ?? "").replace(/[%_]/g, "").trim().slice(0, 60);
    if (!q) return { products: [], categories: [], brands: [] };
    const [p, categories, brands] = await Promise.all([shopProducts({ q, limit: 6, count: false }), all("SELECT slug,name,name_si FROM categories WHERE is_active=1 AND (name LIKE ?1 OR name_si LIKE ?1) ORDER BY sort LIMIT 4", `%${q}%`),
      all("SELECT DISTINCT brand FROM products WHERE brand LIKE ? AND show_on_web=1 AND is_active=1 AND status='approved' ORDER BY brand LIMIT 4", `%${q}%`)]);
    return { products: p.items, categories, brands: brands.map((b) => b.brand) };
  }),
  // More from the categories a visitor has looked at; the browser sends the IDs and nothing is stored.
  route("GET", "/public/recommend", "public", async (c) => {
    const ids = (c.q("viewed") ?? "").split(",").filter(Boolean).slice(0, 12);
    if (!ids.length) return { items: [] };
    const cats = await all("SELECT DISTINCT c.slug FROM products p JOIN categories c ON c.id=p.category_id WHERE p.id IN (SELECT value FROM json_each(?)) LIMIT 3", JSON.stringify(ids));
    const lists = await Promise.all(cats.map((k) => shopProducts({ category: k.slug, not: ids, limit: 6, stocked: true, count: false })));
    return { items: lists.flatMap((l) => l.items).slice(0, 12) };
  }),
  route("POST", "/public/cart", "public", z.object({ branch: z.string().max(64).default(""), items: z.array(z.object({ id: z.string().min(1).max(64), qty: z.number().int().min(1).max(99) })).min(1).max(60) }), async (c) => {
    const found = await shopProducts({ ids: c.body.items.map((i) => i.id), branch: c.body.branch, limit: 60, count: false }), by = new Map(found.items.map((p) => [p.id, p]));
    const items = c.body.items.map((i) => { const p = by.get(i.id), price = p ? (p.offer_cents ?? p.price_cents) : null; return { id: i.id, qty: i.qty, ok: !!p, in_stock: p ? p.in_stock : null, price_cents: price, line_cents: price == null ? null : price * i.qty }; });
    return { items, total_cents: items.reduce((a, i) => a + (i.ok && i.in_stock !== 0 ? (i.line_cents ?? 0) : 0), 0), unpriced: items.some((i) => i.ok && i.in_stock !== 0 && i.price_cents == null) };
  }),
  route("GET", "/health", "public", async () => ({ ok: !!(await first("SELECT 1 ok")) })),
  route("POST", "/customer/login", "public", z.object({ mobile: z.string().max(20), pin: z.string().regex(/^\d{6}$/, "PIN is 6 digits") }), async (c) => {
    const m = normalMobile(c.body.mobile);
    if (!m) throw new AppError(422, "INVALID", "Enter a 10-digit mobile number.");
    // A 6-digit PIN is guessable, so failures are capped per number as well as per address.
    await rateLimit(`cust-ip:${c.ip}`, 20, 900); await rateLimit(`cust:${m}`, 5, 3600);
    const r = await first("SELECT id,pin_hash FROM customers WHERE mobile=? AND is_active=1", m);
    if (!(await verifySecret(c.body.pin, r?.pin_hash))) throw new AppError(401, "BAD_LOGIN", "Mobile number or PIN is not correct.");
    await clearLimit(`cust:${m}`);
    const token = randomToken();
    await tx([stmt("DELETE FROM customer_sessions WHERE expires_at<?", now()), insert("customer_sessions", { token_hash: await sha256(token), customer_id: r!.id, expires_at: new Date(Date.now() + DAYS * 864e5).toISOString() })]);
    return json({ ok: true }, 200, { "set-cookie": cookie(CUSTOMER_COOKIE, token, DAYS * 86400, c.url.protocol === "https:") });
  }),
  route("POST", "/customer/pin", "customer", z.object({ current: z.string().regex(/^\d{6}$/, "PIN is 6 digits"), pin: z.string().regex(/^\d{6}$/, "PIN is 6 digits") }), async (c) => {
    // Shares the sign-in cap, so a borrowed phone cannot be used to guess the old PIN.
    await rateLimit(`cust:${c.customer.mobile}`, 5, 3600);
    const r = await first("SELECT pin_hash FROM customers WHERE id=?", c.customer.id);
    if (!(await verifySecret(c.body.current, r?.pin_hash))) throw new AppError(422, "BAD_PIN", "The current PIN is not correct.");
    if (c.body.pin === c.body.current) throw new AppError(422, "SAME_PIN", "Choose a PIN different from the current one.");
    const here = await sha256(readCookie(c.req.headers, CUSTOMER_COOKIE)!);
    await tx([stmt("UPDATE customers SET pin_hash=? WHERE id=?", await hashSecret(c.body.pin), c.customer.id), stmt("DELETE FROM customer_sessions WHERE customer_id=? AND token_hash<>?", c.customer.id, here)]);
    await clearLimit(`cust:${c.customer.mobile}`);
    return { ok: true };
  }),
  route("POST", "/customer/logout", "public", async (c) => {
    const t = readCookie(c.req.headers, CUSTOMER_COOKIE);
    if (t) await run("DELETE FROM customer_sessions WHERE token_hash=?", await sha256(t));
    return json({ ok: true }, 200, { "set-cookie": cookie(CUSTOMER_COOKIE, "", 0, c.url.protocol === "https:") });
  }),
  route("GET", "/customer/me", "customer", async (c) => {
    const v = await customerView(c.customer.id), rule = await loyaltyRule();
    const [ledger, purchases] = await Promise.all([
      all("SELECT at,kind,points,expires_on FROM loyalty_transactions WHERE customer_id=? ORDER BY at DESC,rowid DESC LIMIT 50", c.customer.id),
      all("SELECT s.invoice_no,s.public_token,s.at,s.total_cents,s.refunded_cents,b.name branch_name FROM sales s JOIN branches b ON b.id=s.branch_id WHERE s.customer_id=? ORDER BY s.at DESC LIMIT 50", c.customer.id),
    ]);
    return { name: v.name, customer_no: v.customer_no, mobile: v.mobile, points: v.points_balance, tier: v.tier, point_value_cents: rule.approved ? rule.redeem_cents_per_point : null, ledger, purchases };
  }),
];
export async function publicReceipt(token: string) {
  const s = await first("SELECT id FROM sales WHERE public_token=?", token);
  if (!s) throw notFound("Receipt");
  return s.id as string;
}
