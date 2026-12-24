"use client";
import { Flashlight, FlashlightOff, X } from "lucide-react";
import { Dialog as D } from "radix-ui";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button, Input, Notice } from "@/components/ui";

type Detector = { detect: (v: CanvasImageSource) => Promise<{ rawValue: string; boundingBox?: DOMRectReadOnly }[]> };
const KINDS = ["ean_13", "ean_8", "upc_a", "code_128", "code_39", "itf"], GONE = 1500;
let audio: AudioContext | null = null;
const beep = () => { try { audio ??= new AudioContext(); void audio.resume(); const o = audio.createOscillator(), g = audio.createGain(); o.frequency.value = 1760; g.gain.value = 0.12; o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + 0.09); } catch { /* no sound on this device */ } };

/** Phones with a built-in barcode reader use it; others (iPhone) use ZXing. */
async function reader(): Promise<(c: HTMLCanvasElement) => Promise<string | null>> {
  const B = (window as unknown as { BarcodeDetector?: { new (o: { formats: string[] }): Detector; getSupportedFormats: () => Promise<string[]> } }).BarcodeDetector;
  const have = B ? (await B.getSupportedFormats().catch(() => [] as string[])).filter((f) => KINDS.includes(f)) : [];
  if (B && have.includes("ean_13") && have.includes("code_128")) {
    const d = new B({ formats: have });
    return async (c) => { const mid = c.height / 2, off = (r: { boundingBox?: DOMRectReadOnly }) => (r.boundingBox ? Math.abs(r.boundingBox.y + r.boundingBox.height / 2 - mid) : 0); return (await d.detect(c)).sort((a, b) => off(a) - off(b))[0]?.rawValue ?? null; };
  }
  const [{ BrowserMultiFormatReader }, { BarcodeFormat: F, DecodeHintType: H }] = await Promise.all([import("@zxing/browser"), import("@zxing/library")]);
  const z = new BrowserMultiFormatReader(new Map<number, unknown>([[H.POSSIBLE_FORMATS, [F.EAN_13, F.EAN_8, F.UPC_A, F.CODE_128, F.CODE_39, F.ITF]], [H.TRY_HARDER, true]]) as never);
  return async (c) => { try { return z.decodeFromCanvas(c).getText(); } catch { return null; } };
}

/** Opens the camera straight away. A barcode counts once; it has to leave the picture before it counts again, so holding a pack still never adds it twice. */
export function Scanner({ onCode, onClose, title = "Scan a barcode", children }: { onCode: (c: string) => void; onClose: () => void; title?: string; children?: ReactNode }) {
  const [video, setVideo] = useState<HTMLVideoElement | null>(null), cb = useRef(onCode), track = useRef<MediaStreamTrack | null>(null), [err, setErr] = useState(""), [live, setLive] = useState(false), [torch, setTorch] = useState<boolean | null>(null), [flash, setFlash] = useState(0), [typed, setTyped] = useState(""), [go, setGo] = useState(0);
  cb.current = onCode;
  useEffect(() => {
    if (!video) return;
    let dead = false, stream: MediaStream | null = null, timer = 0, maybe = "", maybeAt = 0, counted = "", seen = 0;
    const wake = () => { if (document.visibilityState === "visible" && stream) void video.play().catch(() => {}); };
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error(), { name: "Insecure" });
        const read = reader();
        stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } } });
        if (dead) return stream.getTracks().forEach((t) => t.stop());
        const t = stream.getVideoTracks()[0], caps = (t.getCapabilities?.() ?? {}) as { torch?: boolean; focusMode?: string[] }; track.current = t;
        if (caps.torch) setTorch(false);
        if (caps.focusMode?.includes("continuous")) void t.applyConstraints({ advanced: [{ focusMode: "continuous" } as MediaTrackConstraintSet] }).catch(() => {});
        video.srcObject = stream; await video.play(); if (dead) return; setLive(true);
        const decode = await read, cv = document.createElement("canvas"), g = cv.getContext("2d", { willReadFrequently: true })!;
        const tick = async () => {
          if (dead) return;
          const w = video.videoWidth, h = video.videoHeight;
          if (w && !video.paused) {
            // A code must read the same twice within 0.8 s: one misread digit would sell the wrong product. ZXing inverts every other picture, so the two reads need not be back to back.
            // Only what the frame on screen covers is read, so a neighbour's barcode is not picked up.
            const box = video.getBoundingClientRect(), k = Math.max(box.width / w, box.height / h) || 1, vw = Math.min(w, box.width / k), ch = Math.min(h, (box.height / k) * 0.5), s = Math.min(2, 1000 / vw);
            // ZXing cannot read a picture whose width is an odd number, so both sides are kept to multiples of 8.
            cv.width = Math.max(8, Math.round((vw * s) / 8) * 8); cv.height = Math.max(8, Math.round((ch * s) / 8) * 8); g.drawImage(video, (w - vw) / 2, (h - ch) / 2, vw, ch, 0, 0, cv.width, cv.height);
            const c = (await decode(cv).catch(() => null))?.trim() ?? "", now = Date.now(); if (dead) return;
            if (c.length >= 4 && c === counted && now - seen < GONE) seen = now;
            else if (c.length >= 4 && c === maybe && now - maybeAt < 800) { counted = c; seen = now; navigator.vibrate?.(60); beep(); setFlash((n) => n + 1); cb.current(c); }
            else if (c.length >= 4) { maybe = c; maybeAt = now; }
          }
          timer = window.setTimeout(tick, 90);
        };
        void tick();
      } catch (e) { const n = (e as Error).name; if (!dead) setErr(n === "NotAllowedError" ? "The camera is blocked. Open the browser's site settings, allow the camera, then press Try again." : n === "NotFoundError" ? "This device has no camera. Type the barcode below." : n === "NotReadableError" ? "Another app is using the camera. Close it, then press Try again." : "The camera could not be opened. Press Try again, or type the barcode below."); }
    })();
    document.addEventListener("visibilitychange", wake);
    return () => { dead = true; clearTimeout(timer); document.removeEventListener("visibilitychange", wake); stream?.getTracks().forEach((t) => t.stop()); track.current = null; };
  }, [video, go]);
  const light = async () => { try { await track.current?.applyConstraints({ advanced: [{ torch: !torch } as MediaTrackConstraintSet] }); setTorch(!torch); } catch { setTorch(null); } };
  return <D.Root open onOpenChange={(o) => !o && onClose()}><D.Portal><D.Content aria-describedby="" onOpenAutoFocus={(e) => e.preventDefault()} className="fixed inset-0 z-[60] flex flex-col bg-[#0d1511] text-white">
    <div className="flex min-h-16 items-center gap-2 px-4 pt-[env(safe-area-inset-top)]"><D.Title className="flex-1 text-lg font-bold">{title}</D.Title>{torch != null && <Button variant="ghost" size="icon" className="text-white hover:bg-white/12" aria-label={torch ? "Light off" : "Light on"} onClick={light}>{torch ? <FlashlightOff className="size-5" /> : <Flashlight className="size-5" />}</Button>}<Button variant="ghost" size="icon" className="text-white hover:bg-white/12" aria-label="Close scanner" onClick={onClose}><X className="size-6" /></Button></div>
    <div className="relative min-h-0 flex-1 overflow-hidden bg-black"><video ref={setVideo} muted playsInline autoPlay className="size-full object-cover" />
      {!err && <div className="pointer-events-none absolute inset-0 grid place-items-center"><div key={flash} className={`relative h-[34%] max-h-56 w-[84%] max-w-lg rounded-2xl border-[3px] shadow-[0_0_0_100vmax_rgb(0_0_0/.45)] ${flash ? "scan-hit" : ""} border-turmeric`}>{live && <span className="scan-line absolute inset-x-4 h-0.5 rounded bg-turmeric" />}</div>{!live && <p className="absolute bottom-6 font-semibold" role="status">Opening the camera…</p>}</div>}
      {err && <div className="absolute inset-0 grid place-content-center gap-4 p-6 text-ink"><Notice tone="bad">{err}</Notice><Button variant="accent" onClick={() => { setErr(""); setLive(false); setGo(go + 1); }}>Try again</Button></div>}</div>
    <div className="grid gap-3 rounded-t-3xl bg-card p-4 pb-[max(16px,env(safe-area-inset-bottom))] text-ink">{children}<form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); const c = typed.trim(); if (c) { cb.current(c); setTyped(""); } }}><Input aria-label="Type the barcode" placeholder="Or type the barcode" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" /><Button type="submit" variant="outline">Add</Button></form></div>
  </D.Content></D.Portal></D.Root>;
}
