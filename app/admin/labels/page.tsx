"use client";
import JsBarcode from "jsbarcode";
import { Printer, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Page, Panel, ProductPicker, type Any } from "@/components/app/kit";
import { Button, Empty, Field, Input, Select, Switch } from "@/components/ui";
import { useApi } from "@/lib/client";
import { gtinOk } from "@/lib/identity";
import { money } from "@/lib/money";

const SIZES: Record<string, [number, number]> = { "38 × 25 mm": [38, 25], "50 × 25 mm": [50, 25], "50 × 30 mm": [50, 30] };
function Label({ p, size, price }: { p: Any; size: [number, number]; price: boolean }) {
  const ref = useRef<SVGSVGElement>(null), code = p.barcode || p.sku;
  useEffect(() => { if (ref.current) JsBarcode(ref.current, code, { format: /^\d{13}$/.test(code) && gtinOk(code) ? "EAN13" : "CODE128", displayValue: false, margin: 0, height: 40, width: 2 }); }, [code]);
  return <div className="flex flex-col items-center justify-between overflow-hidden bg-white text-center text-black" style={{ width: `${size[0]}mm`, height: `${size[1]}mm`, padding: "1mm 2mm", breakAfter: "page", fontSize: "7pt", lineHeight: 1.1 }}><b className="line-clamp-2">{[p.brand !== p.name && p.brand, p.name, p.pack_size].filter(Boolean).join(" ")}</b><svg ref={ref} preserveAspectRatio="none" style={{ width: "100%", height: "9mm" }} /><span className="flex w-full justify-between"><span>{code}</span>{price && p.retail_cents && <b style={{ fontSize: "8.5pt" }}>{money(p.retail_cents)}</b>}</span></div>;
}
export default function Labels() {
  const { data } = useApi<Any[]>("/products"), [rows, setRows] = useState<{ p: Any; n: string }[]>([]), [size, setSize] = useState("50 × 25 mm"), [price, setPrice] = useState(true), [root, setRoot] = useState<HTMLElement | null>(null), s = SIZES[size];
  useEffect(() => { const d = document.createElement("div"); d.className = "print-root"; document.body.appendChild(d); setRoot(d); return () => { document.body.removeChild(d); }; }, []);
  return <Page title="Barcode labels" intro="Products without a barcode use their product ID, which the till can also scan." actions={<Button disabled={!rows.length} onClick={() => print()}><Printer className="size-4" />Print</Button>}><div className="grid gap-4 lg:grid-cols-[1fr_300px]"><div className="grid content-start gap-3"><ProductPicker products={data} onPick={(p) => rows.some((r) => r.p.id === p.id) || setRows([...rows, { p, n: "1" }])} />{rows.length ? rows.map((r, i) => <Panel key={r.p.id} className="flex flex-wrap items-center gap-3 p-3"><div className="rounded border border-line"><Label p={r.p} size={s} price={price} /></div><Input aria-label={`Copies for ${r.p.name}`} inputMode="numeric" className="w-20" value={r.n} onChange={(e) => setRows(rows.map((x, j) => (i === j ? { ...x, n: e.target.value.replace(/\D/g, "").slice(0, 3) } : x)))} /><span>copies</span><Button variant="ghost" size="icon" className="ml-auto" aria-label={`Remove ${r.p.name}`} onClick={() => setRows(rows.filter((_, j) => j !== i))}><X className="size-4" /></Button></Panel>) : <Panel><Empty title="Add products to print">Search above, then set how many copies you need.</Empty></Panel>}</div><Panel className="grid content-start gap-3 self-start p-4"><Field label="Label size">{(id) => <Select id={id} value={size} onChange={(e) => setSize(e.target.value)}>{Object.keys(SIZES).map((k) => <option key={k}>{k}</option>)}</Select>}</Field><Switch label="Print the selling price" checked={price} onChange={setPrice} /></Panel></div>
    {root && createPortal(<><style>{`@page{size:${s[0]}mm ${s[1]}mm;margin:0}`}</style>{rows.flatMap((r) => Array.from({ length: Number(r.n) || 0 }, (_, i) => <Label key={`${r.p.id}-${i}`} p={r.p} size={s} price={price} />))}</>, root)}</Page>;
}
