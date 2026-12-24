"use client";
import { useEffect, useRef, useState } from "react";
import { Button, Modal, Notice } from "@/components/ui";

/** Crops and re-encodes in the browser. Drawing to a canvas also drops camera location data from the file. */
export function Cropper({ file, aspect, width, onDone, onClose }: { file: File; aspect: number; width: number; onDone: (b: Blob) => Promise<void>; onClose: () => void }) {
  const cv = useRef<HTMLCanvasElement>(null), [img, setImg] = useState<ImageBitmap | null>(null), [z, setZ] = useState(1), [pos, setPos] = useState({ x: 0.5, y: 0.5 }), [err, setErr] = useState(""), [busy, setBusy] = useState(false), drag = useRef<{ x: number; y: number } | null>(null), H = Math.round(width / aspect);
  useEffect(() => { let on = true; createImageBitmap(file, { imageOrientation: "from-image" }).then((b) => on && setImg(b), () => on && setErr("This file is not a photo the browser can read.")); return () => { on = false; }; }, [file]);
  const fit = img ? Math.min(width / img.width, H / img.height) : 1, k = fit * z;
  useEffect(() => { const c = cv.current?.getContext("2d"); if (!c || !img) return; c.fillStyle = "#fff"; c.fillRect(0, 0, width, H); c.imageSmoothingQuality = "high"; c.drawImage(img, (width - img.width * k) * pos.x, (H - img.height * k) * pos.y, img.width * k, img.height * k); }, [img, k, pos, width, H]);
  const clamp = (n: number) => Math.min(1, Math.max(0, n));
  const save = async () => { setBusy(true); setErr(""); try { const as = (t: string) => new Promise<Blob | null>((r) => cv.current!.toBlob(r, t, 0.84)); let b = await as("image/webp"); if (b?.type !== "image/webp") b = await as("image/jpeg"); if (!b) throw new Error("The photo could not be saved."); await onDone(b); } catch (e) { setErr((e as Error).message); setBusy(false); } };
  return <Modal open onClose={onClose} title="Crop the photo" description="Drag to move it. Use the slider to zoom." footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button busy={busy} disabled={!img} onClick={save}>Save photo</Button></>}>{err && <div className="mb-3"><Notice tone="bad">{err}</Notice></div>}
    <canvas ref={cv} width={width} height={H} className="w-full touch-none rounded-lg border border-line bg-white" style={{ aspectRatio: aspect }} onPointerDown={(e) => { drag.current = { x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId); }} onPointerUp={() => { drag.current = null; }} onPointerMove={(e) => { if (!drag.current || !img) return; const s = width / e.currentTarget.clientWidth, dx = (e.clientX - drag.current.x) * s, dy = (e.clientY - drag.current.y) * s, rx = width - img.width * k, ry = H - img.height * k; drag.current = { x: e.clientX, y: e.clientY }; setPos((p) => ({ x: Math.abs(rx) < 1 ? p.x : clamp(p.x + dx / rx), y: Math.abs(ry) < 1 ? p.y : clamp(p.y + dy / ry) })); }} />
    <label className="mt-4 grid gap-1 font-semibold">Zoom<input type="range" min={1} max={5} step={0.02} value={z} onChange={(e) => setZ(Number(e.target.value))} className="h-11 w-full accent-[var(--brand)]" /></label></Modal>;
}
