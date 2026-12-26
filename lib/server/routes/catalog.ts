import { z } from "zod";
import { gtinOk, identityKey, slugify } from "../../identity";
import { masterCategory } from "../../master-categories";
import { PHOTO_PACK } from "../../photo-pack";
import { parseCents, parseE5 } from "../../money";
import { can } from "../auth";
import { all, first, insert, insertMany, now, stmt, tx, uid, update, type Row } from "../db";
import { deleteMedia, putMedia } from "../media";
import { AppError, bad, conflict, notFound } from "../error";
import { zBool, route, zCents, zDate, zId, zOpt } from "../http";

const zBarcode = z.string().trim().max(40).regex(/^[\x21-\x7e]*$/, "Barcode has unsupported characters").nullish().transform((v) => v || null);
const packSchema = z.object({ id: zId.nullish(), label: z.string().trim().min(1).max(30), units: z.number().int().min(1).max(100000), barcode: zBarcode, mrp_cents: zCents.min(1).nullish(), retail_cents: zCents.min(1).nullish(), wholesale_cents: zCents.min(1).nullish(), is_active: zBool.default(true) });
const productSchema = z.object({
  sku: z.string().trim().max(40).optional(), name: z.string().trim().min(1).max(160), name_si: zOpt(160), brand: zOpt(80), category_id: zId.nullish(), supplier_id: zId.nullish(), pack_size: zOpt(60),
  barcode: zBarcode, uom: z.enum(["unit", "packet", "bottle", "kg", "g", "l", "ml", "m"]).default("unit"), case_qty: z.number().int().min(1).nullish(), ref_cost_e5: z.number().int().min(0).nullish(), mrp_cents: zCents.min(1).nullish(),
  retail_cents: zCents.min(1).nullish(), wholesale_cents: zCents.min(1).nullish(), min_stock_milli: z.number().int().min(0).default(0), description: zOpt(1000), description_si: zOpt(1000), quick_add: zBool.default(false), packs: z.array(packSchema).max(12).default([]),
});
const SENSITIVE = ["name", "mrp_cents", "retail_cents", "wholesale_cents", "barcode", "uom"] as const;

async function barcodeFree(codes: (string | null | undefined)[], productId: string) {
  const list = codes.filter(Boolean) as string[];
  if (new Set(list).size !== list.length) throw bad("The same barcode is used twice on this product.");
  if (!list.length) return;
  const hit = await first(`SELECT name FROM products WHERE id<>? AND barcode IN (SELECT value FROM json_each(?)) UNION SELECT p.name FROM product_packs k JOIN products p ON p.id=k.product_id WHERE k.product_id<>? AND k.barcode IN (SELECT value FROM json_each(?))`, productId, JSON.stringify(list), productId, JSON.stringify(list));
  if (hit) throw conflict(`That barcode already belongs to ${hit.name}.`, "DUPLICATE_BARCODE");
}
const packStmts = (productId: string, packs: z.output<typeof packSchema>[]) => [
  stmt("DELETE FROM product_packs WHERE product_id=? AND id NOT IN (SELECT value FROM json_each(?))", productId, JSON.stringify(packs.map((p) => p.id).filter(Boolean))),
  ...packs.map((p) => {
    const r: Row = { label: p.label, units: p.units, barcode: p.barcode, mrp_cents: p.mrp_cents ?? null, retail_cents: p.retail_cents ?? null, wholesale_cents: p.wholesale_cents ?? null, is_active: p.is_active };
    return p.id ? stmt(`UPDATE product_packs SET ${Object.keys(r).map((k) => `${k}=?`).join(",")} WHERE id=? AND product_id=?`, ...Object.values(r), p.id, productId) : insert("product_packs", { id: uid(), product_id: productId, ...r });
  }),
];
export const hideCost = (u: { permissions: string[] }, rows: Row[]) => {
  if (!can(u, "cost.view")) for (const r of rows) { delete r.ref_cost_e5; delete r.unit_cost_e5; delete r.cost_cents; delete r.purchase_uom; delete r.review_notes; delete r.source_ref; }
  return rows;
};
async function product(id: string) {
  const p = await first("SELECT * FROM products WHERE id=?", id);
  if (!p) throw notFound("Product");
  return p;
}

export const catalogRoutes = [
  route("GET", "/products", "products.view", async (c) => {
    const rows = await all(`SELECT p.*,c.name category_name,s.name supplier_name,(SELECT COUNT(*) FROM product_packs k WHERE k.product_id=p.id) pack_count,
      (SELECT r2_key FROM product_images i WHERE i.product_id=p.id AND i.status<>'rejected' ORDER BY i.status='approved' DESC,is_primary DESC LIMIT 1) image,
      (SELECT COUNT(*) FROM product_images i WHERE i.product_id=p.id AND i.status='pending') pending_images,
      (SELECT COUNT(*) FROM products d WHERE d.identity_key=p.identity_key) same_identity
      FROM products p LEFT JOIN categories c ON c.id=p.category_id LEFT JOIN suppliers s ON s.id=p.supplier_id ORDER BY p.name COLLATE NOCASE`);
    return hideCost(c.user, rows);
  }),
  // One selling price per shop. No row means the shop uses the normal price.
  route("GET", "/branch-prices", "products.view", async (c) => {
    const [items, own] = await Promise.all([
      all(`SELECT p.id item_id,p.id product_id,NULL pack_label,p.sku,p.name,p.brand,p.pack_size,p.barcode,p.category_id,p.mrp_cents,p.retail_cents,(SELECT r2_key FROM product_images i WHERE i.product_id=p.id AND i.status<>'rejected' ORDER BY i.status='approved' DESC,is_primary DESC LIMIT 1) image,0 units FROM products p WHERE p.status<>'rejected' AND p.retail_cents IS NOT NULL
        UNION ALL SELECT k.id,p.id,k.label,p.sku,p.name,p.brand,p.pack_size,k.barcode,p.category_id,k.mrp_cents,k.retail_cents,NULL,k.units FROM product_packs k JOIN products p ON p.id=k.product_id WHERE p.status<>'rejected' AND k.is_active=1 AND k.retail_cents IS NOT NULL ORDER BY 5 COLLATE NOCASE,2,13`),
      all("SELECT branch_id,item_id,retail_cents FROM branch_prices WHERE branch_id IN (SELECT value FROM json_each(?))", JSON.stringify(c.user.branches)),
    ]);
    const m = new Map<string, Record<string, number>>();
    for (const o of own) m.set(o.item_id, { ...m.get(o.item_id), [o.branch_id]: o.retail_cents });
    return items.map((i) => ({ ...i, prices: m.get(i.item_id) ?? {} }));
  }),
  route("PUT", "/branch-prices", "products.approve", z.object({ items: z.array(z.object({ branch_id: zId, item_id: zId, retail_cents: zCents.min(1).nullable() })).min(1).max(1500) }), async (c) => {
    const list = c.body.items, ids = JSON.stringify([...new Set(list.map((i) => i.item_id))]);
    if (list.some((i) => !c.user.branches.includes(i.branch_id))) throw new AppError(403, "FORBIDDEN", "You are not assigned to that branch.");
    if (new Set(list.map((i) => `${i.branch_id}|${i.item_id}`)).size !== list.length) throw bad("The same price was sent twice.");
    const [found, old] = await Promise.all([
      all("SELECT id item_id,id product_id,NULL pack_id,name,mrp_cents FROM products WHERE id IN (SELECT value FROM json_each(?1)) UNION ALL SELECT k.id,k.product_id,k.id,p.name||' '||k.label,k.mrp_cents FROM product_packs k JOIN products p ON p.id=k.product_id WHERE k.id IN (SELECT value FROM json_each(?1))", ids),
      all("SELECT branch_id,item_id,retail_cents FROM branch_prices WHERE item_id IN (SELECT value FROM json_each(?))", ids),
    ]);
    const by = new Map(found.map((f) => [f.item_id, f])), was = new Map(old.map((o) => [`${o.branch_id}|${o.item_id}`, o.retail_cents]));
    const full = list.map((i) => {
      const f = by.get(i.item_id);
      if (!f) throw notFound("Product");
      if (i.retail_cents != null && f.mrp_cents && i.retail_cents > f.mrp_cents) throw bad(`${f.name} cannot be sold above its MRP.`, "ABOVE_MRP");
      return { ...i, product_id: f.product_id, pack_id: f.pack_id, from: was.get(`${i.branch_id}|${i.item_id}`) ?? null };
    }).filter((i) => i.from !== i.retail_cents);
    if (!full.length) return { changed: 0 };
    const json = JSON.stringify(full);
    await tx([
      stmt("DELETE FROM branch_prices WHERE EXISTS (SELECT 1 FROM json_each(?) j WHERE j.value->>'branch_id'=branch_prices.branch_id AND j.value->>'item_id'=branch_prices.item_id)", json),
      stmt("INSERT INTO branch_prices(branch_id,item_id,product_id,pack_id,retail_cents,updated_at) SELECT value->>'branch_id',value->>'item_id',value->>'product_id',value->>'pack_id',value->>'retail_cents',? FROM json_each(?) WHERE value->>'retail_cents' IS NOT NULL", now(), json),
      ...c.user.branches.map((b) => { const l = full.filter((i) => i.branch_id === b); return l.length ? c.audit("price.branch", "branch", b, { count: l.length, prices: l.slice(0, 200).map((i) => ({ item: i.item_id, from: i.from, to: i.retail_cents })) }, b) : null; }),
    ]);
    return { changed: full.length };
  }),
  route("GET", "/products/:id", "products.view", async (c) => {
    const p = await product(c.params.id);
    const [packs, images, stock] = await Promise.all([
      all("SELECT * FROM product_packs WHERE product_id=? ORDER BY units", p.id), all("SELECT * FROM product_images WHERE product_id=? ORDER BY is_primary DESC,created_at", p.id),
      all("SELECT b.name branch_name,b.id branch_id,COALESCE(i.qty_milli,0) qty_milli FROM branches b LEFT JOIN inventory_balances i ON i.branch_id=b.id AND i.product_id=? WHERE b.id IN (SELECT value FROM json_each(?))", p.id, JSON.stringify(c.user.branches)),
    ]);
    return { ...hideCost(c.user, [p])[0], packs, images, stock };
  }),
  route("POST", "/products", "products.manage", productSchema, async (c) => {
    const { packs, sku, ...r } = c.body, id = uid();
    await barcodeFree([r.barcode, ...packs.map((p) => p.barcode)], id);
    const n = await first("SELECT COALESCE(MAX(CAST(substr(sku,6) AS INTEGER)),0)+1 n FROM products WHERE sku GLOB 'PREM-[0-9]*'");
    const finalSku = sku || `PREM-${String(n!.n).padStart(4, "0")}`;
    await tx([insert("products", { id, sku: finalSku, slug: `${slugify([r.brand, r.name, r.pack_size].filter(Boolean).join(" ")) || "item"}-${finalSku.toLowerCase()}`.replace(/[^a-z0-9-]/g, "-"), ...r, identity_key: identityKey(r.name, r.brand, r.pack_size), created_at: now(), updated_at: now() }), ...packStmts(id, packs), c.audit("product.create", "product", id, { sku: finalSku })]);
    return { id };
  }),
  route("PATCH", "/products/:id", "products.manage", productSchema, async (c) => {
    const old = await product(c.params.id), { packs, sku, ...r } = c.body;
    await barcodeFree([r.barcode, ...packs.map((p) => p.barcode)], old.id);
    const set: Row = { ...r, identity_key: identityKey(r.name, r.brand, r.pack_size), updated_at: now() };
    if (sku) set.sku = sku;
    if (!can(c.user, "cost.view")) delete set.ref_cost_e5;
    const oldPacks = await all("SELECT id,label,units,barcode,mrp_cents,retail_cents,wholesale_cents FROM product_packs WHERE product_id=? ORDER BY id", old.id);
    const above = await first("SELECT b.name FROM branch_prices x JOIN branches b ON b.id=x.branch_id WHERE x.product_id=? AND x.retail_cents>(SELECT j.value->>'m' FROM json_each(?) j WHERE j.value->>'id'=x.item_id)", old.id, JSON.stringify([{ id: old.id, m: r.mrp_cents ?? null }, ...packs.map((p) => ({ id: p.id ?? "", m: p.mrp_cents ?? null }))]));
    if (above) throw bad(`The price in ${above.name} is higher than this MRP. Lower it in Shop prices first.`, "ABOVE_MRP");
    const packKey = (l: Row[]) => JSON.stringify(l.map((p) => [p.id ?? null, p.label, p.units, p.barcode ?? null, p.mrp_cents ?? null, p.retail_cents ?? null, p.wholesale_cents ?? null]).sort((a, b) => String(a[0]).localeCompare(String(b[0]))));
    const changed = SENSITIVE.filter((k) => (r[k] ?? null) !== (old[k] ?? null));
    const sensitive = changed.length > 0 || packKey(oldPacks) !== packKey(packs);
    // Only an approver can change a live price; anyone else's edit sends the product back for approval.
    const back = old.status === "approved" && sensitive && !can(c.user, "products.approve");
    if (back || (old.status === "approved" && r.retail_cents == null)) Object.assign(set, { status: "unverified", is_active: 0, show_on_web: 0, show_price_on_web: 0, is_featured: 0 });
    await tx([update("products", old.id, set), ...packStmts(old.id, packs), c.audit("product.update", "product", old.id, { changed: changed.map((k) => ({ field: k, from: old[k], to: r[k] ?? null })), needs_approval: back })]);
    return { needs_approval: back };
  }),
  route("POST", "/products/:id/review", "products.approve", z.object({ decision: z.enum(["approve", "reject"]), note: zOpt() }), async (c) => {
    const p = await product(c.params.id);
    if (c.body.decision === "approve" && p.retail_cents == null) throw bad("Set a retail selling price first. MRP is not used as the selling price.", "NO_PRICE");
    const ok = c.body.decision === "approve";
    await tx([update("products", p.id, ok ? { status: "approved", is_active: 1, approved_by: c.user.id, approved_at: now(), updated_at: now() } : { status: "rejected", is_active: 0, show_on_web: 0, show_price_on_web: 0, is_featured: 0, updated_at: now() }), c.audit(`product.${c.body.decision}`, "product", p.id, { note: c.body.note, retail_cents: p.retail_cents })]);
  }),
  route("POST", "/products/:id/barcode", "products.approve", z.object({ barcode: z.string().trim().min(4).max(40).regex(/^[\x21-\x7e]+$/, "That is not a barcode") }), async (c) => {
    const p = await product(c.params.id), b = c.body.barcode;
    await barcodeFree([b, ...(await all("SELECT barcode FROM product_packs WHERE product_id=?", p.id)).map((k) => k.barcode)], p.id);
    await tx([update("products", p.id, { barcode: b, updated_at: now() }), c.audit("product.update", "product", p.id, { changed: [{ field: "barcode", from: p.barcode, to: b }] })]);
  }),
  route("POST", "/products/:id/visibility", "products.approve", z.object({ is_active: zBool, show_on_web: zBool, show_price_on_web: zBool, is_featured: zBool }), async (c) => {
    const p = await product(c.params.id);
    if (p.status !== "approved") throw conflict("Approve this product first.", "NOT_APPROVED");
    await tx([update("products", p.id, { ...c.body, updated_at: now() }), c.audit("product.visibility", "product", p.id, c.body)]);
  }),
  route("POST", "/products/:id/images", "products.manage", async (c) => {
    await product(c.params.id);
    const img = await readImage(c.req);
    const id = uid(), key = `products/${c.params.id}/${id}.${img.ext}`;
    await putMedia(key, img.data, img.type);
    const direct = can(c.user, "products.approve");
    await tx([direct ? stmt("UPDATE product_images SET is_primary=0 WHERE product_id=?", c.params.id) : null, insert("product_images", { id, product_id: c.params.id, r2_key: key, status: direct ? "approved" : "pending", is_primary: direct, uploaded_by: c.user.id, created_at: now() }), c.audit("image.upload", "product", c.params.id, { key })]);
    return { id, key, status: direct ? "approved" : "pending" };
  }),
  route("POST", "/images/:id", "products.approve", z.object({ action: z.enum(["approve", "reject", "primary", "delete"]) }), async (c) => {
    const i = await first("SELECT * FROM product_images WHERE id=?", c.params.id);
    if (!i) throw notFound("Image");
    const a = c.body.action;
    await tx([
      a === "primary" || a === "approve" ? stmt("UPDATE product_images SET is_primary=0 WHERE product_id=?", i.product_id) : null,
      a === "delete" ? stmt("DELETE FROM product_images WHERE id=?", i.id) : update("product_images", i.id, { status: a === "reject" ? "rejected" : "approved", is_primary: a !== "reject" }), c.audit(`image.${a}`, "product", i.product_id, { key: i.r2_key })]);
    if (a === "delete") await deleteMedia(i.r2_key);
  }),

  route("POST", "/photos/attach", "products.manage", async (c) => { const added = await attachPhotos(c.user.id); if (added) await c.audit("image.attach_pack", "product", undefined, { added }).run(); return { added }; }),
  route("POST", "/photos/approve", "products.approve", async (c) => {
    // A product that already has an approved photo keeps it as the main one.
    const r = await stmt("UPDATE product_images SET status='approved',is_primary=CASE WHEN EXISTS (SELECT 1 FROM product_images o WHERE o.product_id=product_images.product_id AND o.status='approved') THEN 0 ELSE 1 END WHERE id IN (SELECT MIN(id) FROM product_images WHERE status='pending' GROUP BY product_id)").run();
    await c.audit("image.approve_all", "product", undefined, { approved: r.meta.changes }).run();
    return { approved: r.meta.changes };
  }),

  route("GET", "/categories", "staff", () => all("SELECT c.*,(SELECT COUNT(*) FROM products p WHERE p.category_id=c.id) products FROM categories c ORDER BY sort,name")),
  ...["POST", "PATCH"].map((m) => route(m, m === "POST" ? "/categories" : "/categories/:id", "products.approve", z.object({ name: z.string().trim().min(1).max(60), name_si: zOpt(60), parent_id: zId.nullish(), icon: zOpt(200), sort: z.number().int().default(0), is_active: zBool.default(true) }), async (c) => {
    if (m === "POST") { const id = uid(); await tx([insert("categories", { id, ...c.body, slug: `${slugify(c.body.name) || "category"}-${id.slice(0, 4)}` }), c.audit("category.create", "category", id)]); return { id }; }
    if (c.body.parent_id === c.params.id) throw bad("A category cannot be inside itself.");
    await tx([update("categories", c.params.id, c.body), c.audit("category.update", "category", c.params.id)]);
  })),

  route("GET", "/promotions", "products.view", () => all("SELECT pr.*,p.name product_name,p.sku,p.retail_cents,b.name branch_name FROM promotions pr JOIN products p ON p.id=pr.product_id LEFT JOIN branches b ON b.id=pr.branch_id ORDER BY pr.ends_on DESC")),
  ...["POST", "PATCH"].map((m) => route(m, m === "POST" ? "/promotions" : "/promotions/:id", "products.approve", z.object({ name: z.string().trim().min(1).max(80), name_si: zOpt(80), product_id: zId, branch_id: zId.nullish(), price_cents: zCents.min(1).nullish(), bonus_points: z.number().int().min(0).default(0), starts_on: zDate, ends_on: zDate, is_approved: zBool.default(false), show_on_web: zBool.default(false) }), async (c) => {
    const b = c.body, p = await product(b.product_id);
    if (b.price_cents == null && !b.bonus_points) throw bad("Set an offer price or bonus points.");
    if (b.price_cents != null && p.retail_cents != null && b.price_cents >= p.retail_cents) throw bad("The offer price must be lower than the selling price.");
    const id = m === "POST" ? uid() : c.params.id;
    await tx([m === "POST" ? insert("promotions", { id, ...b, branch_id: b.branch_id ?? null, price_cents: b.price_cents ?? null, created_at: now() }) : update("promotions", id, { ...b, branch_id: b.branch_id ?? null, price_cents: b.price_cents ?? null }), c.audit("promotion.save", "promotion", id, b)]);
    return { id };
  })),

  // Import wizard: stage -> review -> commit. Nothing reaches the catalogue until commit, and committed rows stay inactive.
  route("GET", "/imports", "import.manage", () => all("SELECT i.*,u.name created_by_name FROM import_batches i LEFT JOIN users u ON u.id=i.created_by ORDER BY i.created_at DESC LIMIT 50")),
  route("POST", "/imports", "import.manage", z.object({ file_name: z.string().max(200), rows: z.array(z.record(z.string(), z.union([z.string(), z.number(), z.null()]))).min(1, "The file has no rows").max(2000) }), async (c) => {
    const rows = await analyse(c.body.rows), id = uid();
    await tx([insert("import_batches", { id, file_name: c.body.file_name, total: rows.length, created_by: c.user.id, created_at: now() }),
      ...chunk(rows, 250).map((g) => insertMany("import_rows", g.map((r) => ({ id: uid(), batch_id: id, ...r })))), c.audit("import.stage", "import", id, { file: c.body.file_name, rows: rows.length })]);
    return { id };
  }),
  route("GET", "/imports/:id", "import.manage", async (c) => {
    const b = await first("SELECT * FROM import_batches WHERE id=?", c.params.id);
    if (!b) throw notFound("Import");
    const rows = await all("SELECT r.*,p.name dup_name,p.sku dup_sku FROM import_rows r LEFT JOIN products p ON p.id=r.duplicate_of WHERE r.batch_id=? ORDER BY r.line", c.params.id);
    return { ...b, rows: rows.map((r) => ({ ...r, data: JSON.parse(r.data), issues: JSON.parse(r.issues) })) };
  }),
  route("POST", "/imports/:id/actions", "import.manage", z.object({ ids: z.array(zId).min(1).max(2000), action: z.enum(["import", "merge", "skip"]) }), async (c) => {
    const extra = c.body.action === "import" ? " AND severity<>'error'" : c.body.action === "merge" ? " AND duplicate_of IS NOT NULL AND severity<>'error'" : "";
    const r = await stmt(`UPDATE import_rows SET action=? WHERE batch_id=? AND id IN (SELECT value FROM json_each(?)) AND (SELECT status FROM import_batches WHERE id=batch_id)='staged'${extra}`, c.body.action, c.params.id, JSON.stringify(c.body.ids)).run();
    return { changed: r.meta.changes };
  }),
  route("POST", "/imports/:id/discard", "import.manage", async (c) => {
    await tx([stmt("UPDATE import_batches SET status='discarded' WHERE id=? AND status='staged'", c.params.id), c.audit("import.discard", "import", c.params.id)]);
  }),
  route("POST", "/imports/:id/commit", "products.approve", commit),
];

/** WebP normally; JPEG from browsers that cannot encode WebP. The type comes from the bytes, never from the request. */
export async function readImage(req: Request, max = 3_000_000) {
  if (Number(req.headers.get("content-length") ?? 0) > max) throw bad("Image is too large (3 MB maximum).");
  const data = new Uint8Array(await req.arrayBuffer());
  const tag = (o: number) => String.fromCharCode(...data.slice(o, o + 4));
  if (data.length > max) throw bad("Image is too large (3 MB maximum).");
  if (data.length > 16 && tag(0) === "RIFF" && tag(8) === "WEBP") return { data, ext: "webp", type: "image/webp" };
  if (data.length > 16 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) return { data, ext: "jpg", type: "image/jpeg" };
  throw bad("Upload a WebP or JPEG image.");
}
const chunk = <T,>(a: T[], n: number) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));

/** Adds each supplied photo once, as pending. A photo the owner rejected or deleted by hand is not forced back while its row exists. */
async function attachPhotos(userId: string) {
  const pack = JSON.stringify(PHOTO_PACK.map(([sku, n, b, p]) => [sku, identityKey(n, b, p), `static/${sku}.webp`]));
  const r = await stmt(`INSERT INTO product_images (id,product_id,r2_key,status,is_primary,uploaded_by,created_at)
    SELECT lower(hex(randomblob(16))),p.id,json_extract(j.value,'$[2]'),'pending',0,?,? FROM json_each(?) j JOIN products p ON p.sku=json_extract(j.value,'$[0]') AND p.identity_key=json_extract(j.value,'$[1]')
    WHERE NOT EXISTS (SELECT 1 FROM product_images i WHERE i.r2_key=json_extract(j.value,'$[2]'))`, userId, now(), pack).run();
  return r.meta.changes;
}

async function analyse(rows: Row[]) {
  const existing = await all("SELECT id,sku,barcode,identity_key FROM products");
  const bySku = new Map(existing.map((p) => [p.sku.toLowerCase(), p.id])), byCode = new Map(existing.filter((p) => p.barcode).map((p) => [p.barcode, p.id])), byKey = new Map(existing.map((p) => [p.identity_key, p.id]));
  const seenSku = new Map<string, number>(), seenCode = new Map<string, number>(), seenKey = new Map<string, number>();
  return rows.map((raw, i) => {
    const t = (k: string) => { const v = raw[k]; return v == null ? "" : String(v).trim(); };
    const line = i + 2, issues: string[] = [];
    let error = false, dup: string | null = null, dupInFile = false;
    const fail = (m: string) => { issues.push(m); error = true; };
    const cents = (k: string, label: string) => {
      if (!t(k)) return null;
      const v = parseCents(t(k));
      if (v == null) fail(`${label} "${t(k)}" is not a valid amount`); else if (v === 0) { issues.push(`${label} is zero, left blank`); return null; }
      return v;
    };
    const name = t("name"), sku = t("sku"), barcode = t("barcode");
    if (!name) fail("Product name is missing");
    const mrp = cents("mrp", "MRP"), retail = cents("retail", "Selling price"), wholesale = cents("wholesale", "Wholesale price");
    let cost: number | null = null;
    if (t("cost")) { cost = parseE5(t("cost")); if (cost == null) fail(`Purchase price "${t("cost")}" is not a valid amount`); }
    if (mrp && retail && retail > mrp) fail("Selling price is above MRP");
    const caseQty = t("case_qty") ? Number(t("case_qty")) : null;
    if (caseQty != null && !(Number.isInteger(caseQty) && caseQty > 0)) fail("Case quantity must be a whole number");
    if (barcode && /[eE]\+/.test(barcode)) fail("Barcode was damaged by the spreadsheet (scientific notation)");
    else if (barcode && /^\d+$/.test(barcode) && [8, 12, 13, 14].includes(barcode.length) && !gtinOk(barcode)) issues.push("Barcode check digit does not match");
    const key = identityKey(name, t("brand"), t("pack_size"));
    if (sku && seenSku.has(sku.toLowerCase())) fail(`Product ID repeats line ${seenSku.get(sku.toLowerCase())}`);
    if (barcode && seenCode.has(barcode)) fail(`Barcode repeats line ${seenCode.get(barcode)}`);
    if (name && seenKey.has(key)) { issues.push(`Same name, brand and pack as line ${seenKey.get(key)}: confirm whether they differ`); dupInFile = true; }
    seenSku.set(sku.toLowerCase(), line); if (!sku) seenSku.delete(""); if (barcode) seenCode.set(barcode, line); if (!seenKey.has(key)) seenKey.set(key, line);
    dup = (barcode && byCode.get(barcode)) || (sku && bySku.get(sku.toLowerCase())) || byKey.get(key) || null;
    if (dup) issues.push("Matches a product already in the catalogue");
    const review = !!t("status") && !/^(readable|verified|approved|ok)$/i.test(t("status"));
    if (review) issues.push("Source marked for review");
    if (cost == null) issues.push("Purchase price unknown");
    if (retail == null) issues.push("Selling price needed before approval");
    if (t("stock_1") || t("stock_2")) issues.push("Stock columns ignored: count and enter opening stock separately");
    const data = { sku: sku || null, name, name_si: t("name_si") || null, brand: t("brand") || null, category: t("category") || null, supplier: t("supplier") || null, pack_size: t("pack_size") || null, barcode: barcode || null, purchase_uom: t("purchase_uom") || null, case_qty: caseQty, ref_cost_e5: cost, mrp_cents: mrp, retail_cents: retail, wholesale_cents: wholesale, source_ref: t("source_ref") || null, review_notes: [review ? `Source status: ${t("status")}` : "", t("notes")].filter(Boolean).join(". ") || null };
    const severity = error ? "error" : dup || dupInFile ? "duplicate" : review ? "warning" : "ok";
    return { line, data: JSON.stringify(data), issues: JSON.stringify(issues), severity, duplicate_of: dup, action: error || dup ? "skip" : "import" };
  });
}

async function commit(c: Parameters<Parameters<typeof route>[3]>[0]) {
  const id = c.params.id, b = await first("SELECT * FROM import_batches WHERE id=?", id);
  if (!b) throw notFound("Import");
  if (b.status !== "staged") throw conflict("This import was already finished.", "STATE_CHANGED");
  const rows = (await all("SELECT * FROM import_rows WHERE batch_id=? AND action<>'skip' AND severity<>'error' ORDER BY line", id)).map((r) => ({ ...r, d: JSON.parse(r.data) as Row })) as (Row & { d: Row })[];
  if (!rows.length) throw bad("No rows are selected for import.");
  const [sup, cats, nextSku] = await Promise.all([all("SELECT id,name FROM suppliers"), all("SELECT id,name,slug FROM categories"), first("SELECT COALESCE(MAX(CAST(substr(sku,6) AS INTEGER)),0) n FROM products WHERE sku GLOB 'PREM-[0-9]*'")]);
  const supId = new Map(sup.map((s) => [s.name.toLowerCase(), s.id])), newSup: Row[] = [], catId = new Map(cats.flatMap((k) => [[k.name.toLowerCase(), k.id], [k.slug, k.id]]));
  const supplier = (raw: string | null) => {
    // "A; B" lists two suppliers for the item: the first becomes the default, the full text stays in the notes.
    const n = raw?.split(";")[0].trim();
    if (!n) return null;
    if (!supId.has(n.toLowerCase())) { const s = { id: uid(), name: n, created_at: now() }; newSup.push(s); supId.set(n.toLowerCase(), s.id); }
    return supId.get(n.toLowerCase());
  };
  let n = Math.max(nextSku!.n, ...rows.map((r) => Number(/^PREM-(\d+)$/i.exec(r.d.sku ?? "")?.[1] ?? 0)));
  const known = new Set(cats.map((k) => k.id)), suggested = (sku: string, ref: string | null) => { const k = masterCategory(sku, ref); return k && known.has(k) ? k : null; };
  const at = now(), make: Row[] = [], merges: D1PreparedStatement[] = [];
  for (const r of rows) {
    const d = r.d, notes = [d.review_notes, d.supplier?.includes(";") ? `Suppliers: ${d.supplier}` : ""].filter(Boolean).join(". ") || null;
    if (r.action === "merge" && r.duplicate_of) {
      // Merge fills blanks only; an existing value always wins, and prices still go through approval.
      merges.push(stmt("UPDATE products SET name_si=COALESCE(name_si,?),brand=COALESCE(brand,?),pack_size=COALESCE(pack_size,?),barcode=COALESCE(barcode,?),supplier_id=COALESCE(supplier_id,?),ref_cost_e5=COALESCE(ref_cost_e5,?),case_qty=COALESCE(case_qty,?),source_ref=CASE WHEN source_ref IS NULL THEN ? WHEN ? IS NULL OR instr(source_ref,?)>0 THEN source_ref ELSE source_ref||'; '||? END,updated_at=? WHERE id=?",
        d.name_si, d.brand, d.pack_size, d.barcode, supplier(d.supplier), d.ref_cost_e5, d.case_qty, d.source_ref, d.source_ref, d.source_ref, d.source_ref, at, r.duplicate_of));
      continue;
    }
    const sku = d.sku || `PREM-${String(++n).padStart(4, "0")}`;
    const uom = /^kg$/i.test(d.purchase_uom ?? "") ? "kg" : /^packet$/i.test(d.purchase_uom ?? "") ? "packet" : /^bottle$/i.test(d.purchase_uom ?? "") ? "bottle" : "unit";
    make.push({ id: uid(), sku, slug: `${slugify([d.brand !== d.name ? d.brand : "", d.name, d.pack_size].filter(Boolean).join(" ")) || "item"}-${slugify(sku)}`, name: d.name, name_si: d.name_si ?? (/[\u0D80-\u0DFF]/.test(d.name) ? d.name : null), brand: d.brand, category_id: catId.get((d.category ?? "").toLowerCase()) ?? (d.category ? null : suggested(sku, d.source_ref)), supplier_id: supplier(d.supplier), pack_size: d.pack_size, barcode: d.barcode, uom, case_qty: d.case_qty, ref_cost_e5: d.ref_cost_e5, purchase_uom: d.purchase_uom, mrp_cents: d.mrp_cents, retail_cents: d.retail_cents, wholesale_cents: d.wholesale_cents, status: "unverified", is_active: 0, source_ref: d.source_ref, review_notes: notes, identity_key: identityKey(d.name, d.brand, d.pack_size), created_at: at, updated_at: at });
  }
  if (merges.length > 400) throw new AppError(422, "TOO_MANY", "Merge at most 400 rows at a time.");
  await tx([
    insert("state_events", { entity: "import", entity_id: id, from_state: "staged", to_state: "committed", at, user_id: c.user.id }),
    insertMany("suppliers", newSup), ...chunk(make, 250).map((g) => insertMany("products", g)), ...merges,
    stmt("UPDATE import_batches SET status='committed',committed_at=? WHERE id=?", at, id), c.audit("import.commit", "import", id, { created: make.length, merged: merges.length })]);
  return { created: make.length, merged: merges.length, photos: await attachPhotos(c.user.id) };
}
