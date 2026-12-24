"use client";
import { Expand, ShoppingBasket } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { Modal } from "@/components/ui";
import { cn } from "@/lib/cn";
import { mediaUrl } from "@/lib/identity";
import { useShop } from "./cart";

export function Gallery({ images, name }: { images: string[]; name: string }) {
  const { t } = useShop(), [n, setN] = useState(0), [zoom, setZoom] = useState(false), [o, setO] = useState<string | null>(null);
  if (!images.length) return <div className="grid aspect-square place-items-center rounded-xl border border-line bg-white"><ShoppingBasket className="size-24 text-brand/20" strokeWidth={1} /></div>;
  return <div><button type="button" onClick={() => setZoom(true)} aria-label={t.zoom} onPointerMove={(e) => { if (e.pointerType !== "mouse") return; const r = e.currentTarget.getBoundingClientRect(); setO(`${((e.clientX - r.left) / r.width) * 100}% ${((e.clientY - r.top) / r.height) * 100}%`); }} onPointerLeave={() => setO(null)} className="group relative block aspect-square w-full cursor-zoom-in overflow-hidden rounded-xl border border-line bg-white">
    <AnimatePresence initial={false}><motion.img key={images[n]} src={mediaUrl(images[n])} alt={name} width={720} height={720} fetchPriority="high" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }} style={{ transformOrigin: o ?? "center", scale: o ? 1.9 : 1 }} className="absolute inset-0 size-full object-contain p-6" /></AnimatePresence><span className="absolute bottom-3 right-3 grid size-11 place-items-center rounded-full bg-white shadow"><Expand className="size-5" /></span></button>
    {images.length > 1 && <ul className="mt-3 flex flex-wrap gap-2">{images.map((k, i) => <li key={k}><button type="button" aria-label={`${name} ${i + 1}`} aria-current={i === n} onClick={() => setN(i)} className={cn("size-18 overflow-hidden rounded-lg border-2 bg-white", i === n ? "border-brand" : "border-line")}><img src={mediaUrl(k)} alt="" className="size-full object-contain p-1" /></button></li>)}</ul>}
    <Modal open={zoom} onClose={() => setZoom(false)} title={name} wide><div className="overflow-auto"><img src={mediaUrl(images[n])} alt={name} className="mx-auto w-full max-w-[720px] object-contain" /></div></Modal></div>;
}
