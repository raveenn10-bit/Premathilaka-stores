"use client";
import { X } from "lucide-react";
import { Dialog as D } from "radix-ui";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

const SIDE = {
  left: "inset-y-0 left-0 w-[min(88vw,380px)] data-[state=open]:animate-[from-left_.28s_cubic-bezier(.2,.8,.2,1)] data-[state=closed]:animate-[to-left_.18s_ease-in_forwards]",
  right: "inset-y-0 right-0 w-full sm:max-w-[440px] data-[state=open]:animate-[from-right_.28s_cubic-bezier(.2,.8,.2,1)] data-[state=closed]:animate-[to-right_.18s_ease-in_forwards]",
  bottom: "inset-x-0 bottom-0 max-h-[88dvh] rounded-t-2xl data-[state=open]:animate-[from-bottom_.28s_cubic-bezier(.2,.8,.2,1)] data-[state=closed]:animate-[to-bottom_.18s_ease-in_forwards]",
  full: "inset-0 data-[state=open]:animate-[fade_.15s] data-[state=closed]:animate-[fade-out_.12s_forwards]",
};
export function Sheet({ open, onClose, title, side, close, children, footer, head }: { open: boolean; onClose: () => void; title: string; side: keyof typeof SIDE; close: string; children: ReactNode; footer?: ReactNode; head?: ReactNode }) {
  return <D.Root open={open} onOpenChange={(o) => !o && onClose()}><D.Portal>
    <D.Overlay className="fixed inset-0 z-50 bg-[#0b1f16]/50 data-[state=open]:animate-[fade_.2s] data-[state=closed]:animate-[fade-out_.18s_forwards]" />
    <D.Content aria-describedby="" className={cn("fixed z-50 flex flex-col bg-card text-ink shadow-2xl", SIDE[side])}>
      <div className="flex items-center gap-2 border-b border-line py-2 pl-5 pr-2 pt-[max(8px,env(safe-area-inset-top))]"><D.Title className={head ? "sr-only" : "flex-1 text-lg font-bold"}>{title}</D.Title>{head && <div className="min-w-0 flex-1">{head}</div>}<D.Close aria-label={close} className="grid size-11 shrink-0 place-items-center rounded-lg hover:bg-sunk"><X className="size-5" /></D.Close></div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4 pb-[max(16px,env(safe-area-inset-bottom))]">{children}</div>
      {footer && <div className="border-t border-line px-5 py-4 pb-[max(16px,env(safe-area-inset-bottom))]">{footer}</div>}
    </D.Content></D.Portal></D.Root>;
}
