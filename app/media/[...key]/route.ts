import { bindings, first } from "@/lib/server/db";
import { sessionUser } from "@/lib/server/auth";

export const dynamic = "force-dynamic";
/** Public only for approved images; staff can also preview pending ones. */
export async function GET(req: Request, { params }: { params: Promise<{ key: string[] }> }) {
  const key = (await params).key.join("/");
  const open = !!(await first("SELECT 1 FROM product_images WHERE r2_key=? AND status='approved'", key))
    || !!(await first("SELECT 1 FROM banners WHERE r2_key=? AND is_approved=1", key))
    || !!(await first("SELECT 1 FROM settings WHERE key='business' AND json_extract(value,'$.logo_key')=?", key));
  if (!open && !(await sessionUser(req.headers))) return new Response("Not found", { status: 404 });
  const o = await bindings().MEDIA.get(key);
  if (!o) return new Response("Not found", { status: 404 });
  return new Response(o.body, { headers: { "content-type": o.httpMetadata?.contentType === "image/jpeg" ? "image/jpeg" : "image/webp", etag: o.httpEtag, "x-content-type-options": "nosniff", "cache-control": open ? "public, max-age=86400" : "private, no-store" } });
}
