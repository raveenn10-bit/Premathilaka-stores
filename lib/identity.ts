// Shared by the import wizard preview and the server.
export const identityKey = (name: string, brand?: string | null, pack?: string | null) =>
  [name, brand, pack].map((s) => (s ?? "").normalize("NFC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}%.]+/gu, "")).join("|");
/** "static/…" photos ship with the site; everything else is served through the approval check. */
export const mediaUrl = (key: string) => (key.startsWith("site-static/") ? `/images/${key.slice(12)}` : key.startsWith("static/") ? `/images/products/${key.slice(7)}` : `/media/${key}`);
/** Small copy for cards and rows. Only photos that ship with the site have one. */
export const thumbUrl = (key: string) => (key.startsWith("static/") ? `/images/products/s/${key.slice(7)}` : mediaUrl(key));
export const slugify = (s: string) => s.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
/** GS1 check digit for EAN-8, UPC-A, EAN-13 and GTIN-14. */
export function gtinOk(code: string) {
  if (!/^(\d{8}|\d{12}|\d{13}|\d{14})$/.test(code)) return false;
  const d = [...code].map(Number), check = d.pop()!;
  const sum = d.reverse().reduce((a, n, i) => a + n * (i % 2 ? 1 : 3), 0);
  return (10 - (sum % 10)) % 10 === check;
}

/** A smaller file of our own photos for narrower screens. Photos the shop uploads come in one size. */
export const heroSet = (k: string) => (/\/shop\/hero\/[\w-]+\.webp$/.test(k) ? `${mediaUrl(k).replace(".webp", "-1280.webp")} 1280w, ${mediaUrl(k)} 1920w` : undefined);
