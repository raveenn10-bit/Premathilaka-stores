import { z } from "zod";
import { cookie, CUSTOMER_COOKIE, clearLimit, randomToken, rateLimit, readCookie, sha256, verifySecret } from "../auth";
import { all, first, insert, now, run, stmt, today, tx } from "../db";
import { AppError, notFound } from "../error";
import { json, route } from "../http";
import { customerView, loyaltyRule, normalMobile } from "./loyalty";

// Every public query names its columns. Cost, supplier, stock counts and unapproved prices are never selected.
export const PUBLIC_PRODUCT = `p.id,p.slug,p.name,p.name_si,p.brand,p.pack_size,p.uom,p.description,p.description_si,p.is_featured,c.name category_name,c.name_si category_name_si,c.slug category_slug,
  CASE WHEN p.show_price_on_web=1 THEN p.retail_cents END price_cents,
  CASE WHEN p.show_price_on_web=1 THEN (SELECT MIN(price_cents) FROM promotions x WHERE x.product_id=p.id AND x.is_approved=1 AND x.show_on_web=1 AND x.branch_id IS NULL AND x.price_cents<p.retail_cents AND x.starts_on<=?1 AND x.ends_on>=?1) END offer_cents,
  (SELECT r2_key FROM product_images i WHERE i.product_id=p.id AND i.status='approved' ORDER BY is_primary DESC LIMIT 1) image`;
const FROM = "FROM products p LEFT JOIN categories c ON c.id=p.category_id WHERE p.show_on_web=1 AND p.is_active=1 AND p.status='approved'";

export interface ShopProduct { id: string; slug: string; name: string; name_si: string | null; brand: string | null; pack_size: string | null; uom: string; description: string | null; description_si: string | null; is_featured: number; category_name: string | null; category_name_si: string | null; category_slug: string | null; price_cents: number | null; offer_cents: number | null; image: string | null }

export async function shopProducts(o: { q?: string; category?: string; brand?: string; offers?: boolean; featured?: boolean; sort?: string; limit?: number; page?: number } = {}) {
  const like = `%${(o.q ?? "").replace(/[%_]/g, "")}%`, limit = Math.min(o.limit ?? 24, 60), off = Math.max(0, (o.page ?? 1) - 1) * limit;
  const order = o.sort === "price" ? "price_cents IS NULL,COALESCE(offer_cents,price_cents)" : o.sort === "price-desc" ? "COALESCE(offer_cents,price_cents) DESC" : o.sort === "name" ? "p.name" : "p.approved_at DESC,p.name";
  const where = `${FROM} AND (?2='' OR p.name LIKE ?3 OR p.name_si LIKE ?3 OR p.brand LIKE ?3) AND (?4='' OR c.slug=?4 OR c.parent_id=(SELECT id FROM categories WHERE slug=?4)) AND (?5='' OR p.brand=?5) AND (?6=0 OR p.is_featured=1)
    AND (?7=0 OR EXISTS (SELECT 1 FROM promotions x WHERE x.product_id=p.id AND x.is_approved=1 AND x.show_on_web=1 AND x.branch_id IS NULL AND x.price_cents IS NOT NULL AND p.show_price_on_web=1 AND x.starts_on<=?1 AND x.ends_on>=?1))`;
  const args = [today(), o.q ?? "", like, o.category ?? "", o.brand ?? "", o.featured ? 1 : 0, o.offers ? 1 : 0] as const;
  const [items, n] = await Promise.all([all<ShopProduct>(`SELECT ${PUBLIC_PRODUCT} ${where} ORDER BY ${order} LIMIT ${limit} OFFSET ${off}`, ...args), first<{ n: number }>(`SELECT COUNT(*) n ${where}`, ...args)]);
  return { items, total: n!.n, pages: Math.ceil(n!.n / limit) };
}
export const shopProduct = (slug: string) => first<ShopProduct>(`SELECT ${PUBLIC_PRODUCT} ${FROM} AND p.slug=?2`, today(), slug);
export const shopCategories = () => all<{ slug: string; name: string; name_si: string | null; icon: string | null; n: number }>("SELECT c.slug,c.name,c.name_si,c.icon,(SELECT COUNT(*) FROM products p WHERE p.category_id=c.id AND p.show_on_web=1 AND p.is_active=1 AND p.status='approved') n FROM categories c WHERE c.is_active=1 AND c.parent_id IS NULL ORDER BY c.sort");
export const shopBrands = () => all<{ brand: string }>("SELECT DISTINCT brand FROM products WHERE brand IS NOT NULL AND show_on_web=1 AND is_active=1 AND status='approved' ORDER BY brand");
export const shopBranches = () => all<{ id: string; name: string; address: string; phone: string | null; whatsapp: string | null; hours: string | null; map_url: string | null }>("SELECT id,name,address,phone,whatsapp,hours,map_url FROM branches WHERE is_active=1 AND show_on_web=1 ORDER BY code");
export const shopBanners = () => all<{ id: string; title: string; title_si: string | null; body: string | null; body_si: string | null; link: string | null; r2_key: string | null }>("SELECT id,title,title_si,body,body_si,link,r2_key FROM banners WHERE is_approved=1 ORDER BY sort,created_at DESC LIMIT 6");
export const shopBillers = () => all<{ name: string; category: string }>("SELECT name,category FROM billers WHERE is_active=1 AND show_on_web=1 ORDER BY category,name");

const DAYS = 14;
export const publicRoutes = [
  route("GET", "/public/products", "public", (c) => shopProducts({ q: c.q("q")?.slice(0, 60), category: c.q("category") ?? "", brand: c.q("brand") ?? "", offers: c.q("offers") === "1", sort: c.q("sort") ?? "", page: Number(c.q("page")) || 1 })),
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
