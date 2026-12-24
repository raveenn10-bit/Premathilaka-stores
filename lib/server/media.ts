import { bindings, first, now, run } from "./db";
import { bad } from "./error";

/** Photos go to R2 when a bucket is bound as MEDIA, otherwise to D1, whose rows hold up to 2 MB. */
const D1_MAX = 1_200_000;

export async function putMedia(key: string, data: Uint8Array, type: string) {
  const r2 = bindings().MEDIA;
  if (r2) { await r2.put(key, data, { httpMetadata: { contentType: type } }); return; }
  if (data.length > D1_MAX) throw bad("This photo is too large. Crop it closer or choose a smaller one.");
  let s = "";
  for (let i = 0; i < data.length; i += 8192) s += String.fromCharCode(...data.subarray(i, i + 8192));
  await run("INSERT INTO media_files (key,type,data,created_at) VALUES (?,?,?,?)", key, type, btoa(s), now());
}
export async function getMedia(key: string): Promise<{ body: BodyInit; type: string } | null> {
  const o = await bindings().MEDIA?.get(key);
  if (o) return { body: o.body, type: o.httpMetadata?.contentType === "image/jpeg" ? "image/jpeg" : "image/webp" };
  const r = await first<{ type: string; data: string }>("SELECT type,data FROM media_files WHERE key=?", key);
  return r ? { body: Uint8Array.from(atob(r.data), (c) => c.charCodeAt(0)), type: r.type } : null;
}
export async function deleteMedia(key: string) {
  await bindings().MEDIA?.delete(key);
  await run("DELETE FROM media_files WHERE key=?", key);
}
