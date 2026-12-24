"use client";
import { useEffect, useRef, useState } from "react";
import { Modal, Notice } from "@/components/ui";

/** Uses the browser's own detector where there is one, and ZXing elsewhere (iPhone Safari). */
export function Scanner({ onCode, onClose }: { onCode: (c: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null), cb = useRef(onCode), [err, setErr] = useState("");
  cb.current = onCode;
  useEffect(() => {
    let stop = () => {}, dead = false, last = "", lastAt = 0;
    const hit = (c: string) => { if (c === last && Date.now() - lastAt < 1800) return; last = c; lastAt = Date.now(); navigator.vibrate?.(60); cb.current(c); };
    (async () => {
      try {
        const v = video.current!, D = (window as unknown as { BarcodeDetector?: { new (o: { formats: string[] }): { detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]> }; getSupportedFormats: () => Promise<string[]> } }).BarcodeDetector;
        const want = ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "itf"], have = D ? (await D.getSupportedFormats().catch(() => [])).filter((f) => want.includes(f)) : [];
        if (D && have.length) {
          const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
          stop = () => s.getTracks().forEach((t) => t.stop());
          if (dead) return stop();
          v.srcObject = s; await v.play();
          const d = new D({ formats: have }), loop = async () => { if (dead) return; const r = await d.detect(v).catch(() => []); if (r[0]) hit(r[0].rawValue); setTimeout(loop, 140); };
          void loop();
        } else {
          const { BrowserMultiFormatReader } = await import("@zxing/browser");
          const c = await new BrowserMultiFormatReader().decodeFromConstraints({ video: { facingMode: "environment" } }, v, (r) => { if (r) hit(r.getText()); });
          stop = () => c.stop();
          if (dead) stop();
        }
      } catch { setErr("The camera could not be opened. Allow camera access in the browser, or type the barcode."); }
    })();
    return () => { dead = true; stop(); };
  }, []);
  return <Modal open onClose={onClose} title="Scan a barcode" description="Hold the barcode inside the frame. Keep scanning to add more.">{err ? <Notice tone="bad">{err}</Notice> : <div className="relative overflow-hidden rounded-lg bg-black"><video ref={video} muted playsInline className="aspect-[4/3] w-full object-cover" /><div className="pointer-events-none absolute inset-x-8 top-1/2 h-24 -translate-y-1/2 rounded-lg border-2 border-turmeric" /></div>}</Modal>;
}
