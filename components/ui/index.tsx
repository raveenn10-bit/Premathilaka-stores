"use client";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2, X } from "lucide-react";
import { Dialog as D, Slot, Switch as S } from "radix-ui";
import { useId, type ComponentProps, type ReactNode } from "react";
import { cn } from "@/lib/cn";

const button = cva("inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-xl font-semibold transition-[background-color,border-color,transform,opacity] duration-150 active:scale-[.98] disabled:pointer-events-none disabled:opacity-50", {
  variants: {
    variant: {
      primary: "bg-brand text-brand-ink hover:opacity-90", accent: "bg-turmeric text-turmeric-ink hover:brightness-95", outline: "border border-line bg-card text-ink hover:bg-sunk",
      ghost: "text-ink hover:bg-sunk", danger: "bg-chili-soft text-chili hover:brightness-95",
    },
    size: { sm: "min-h-9 px-3 text-sm", md: "min-h-11 px-4 text-[15px]", lg: "min-h-13 px-6 text-base", icon: "size-11 shrink-0" },
  },
  defaultVariants: { variant: "primary", size: "md" },
});
export function Button({ className, variant, size, asChild, busy, children, ...p }: ComponentProps<"button"> & VariantProps<typeof button> & { asChild?: boolean; busy?: boolean }) {
  if (asChild) return <Slot.Root className={cn(button({ variant, size }), className)} {...p}>{children}</Slot.Root>;
  return <button type="button" className={cn(button({ variant, size }), className)} aria-busy={busy || undefined} {...p} disabled={busy || p.disabled}>{busy && <Loader2 className="size-4 animate-spin" />}{children}</button>;
}
export function Field({ label, hint, error, children, className }: { label: string; hint?: ReactNode; error?: string; className?: string; children: (id: string, describe?: string) => ReactNode }) {
  const id = useId(), d = hint || error ? `${id}-d` : undefined;
  return <div className={cn("grid content-start gap-1.5", className)}><label htmlFor={id} className="text-sm font-semibold">{label}</label>{children(id, d)}{(error || hint) && <p id={d} className={cn("text-sm", error ? "text-chili" : "text-soft")}>{error ?? hint}</p>}</div>;
}
export const Input = ({ className, ...p }: ComponentProps<"input">) => <input className={cn("field", className)} {...p} />;
export const Textarea = ({ className, ...p }: ComponentProps<"textarea">) => <textarea className={cn("field min-h-24", className)} {...p} />;
export const Select = ({ className, ...p }: ComponentProps<"select">) => <select className={cn("field pr-8", className)} {...p} />;
export function Switch({ checked, onChange, label, hint, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string; disabled?: boolean }) {
  const id = useId();
  return <div className="flex min-h-11 items-center justify-between gap-4"><label htmlFor={id} className="text-sm font-semibold">{label}{hint && <span className="block font-normal text-soft">{hint}</span>}</label>
    <S.Root id={id} checked={checked} onCheckedChange={onChange} disabled={disabled} className="h-7 w-12 shrink-0 rounded-full bg-line p-0.5 transition-colors data-[state=checked]:bg-brand disabled:opacity-50"><S.Thumb className="block size-6 rounded-full bg-white shadow transition-transform data-[state=checked]:translate-x-5 dark:data-[state=checked]:bg-deep" /></S.Root></div>;
}
const tones = { neutral: "bg-sunk text-soft", good: "bg-brand-soft text-brand", warn: "bg-amber-soft text-amber-ink", bad: "bg-chili-soft text-chili" };
export const Badge = ({ tone = "neutral", children }: { tone?: keyof typeof tones; children: ReactNode }) => <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold leading-none", tones[tone])}>{children}</span>;
export function Modal({ open, onClose, title, description, children, footer, wide }: { open: boolean; onClose: () => void; title: string; description?: string; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  return <D.Root open={open} onOpenChange={(o) => !o && onClose()}><D.Portal>
    <D.Overlay className="fixed inset-0 z-50 bg-black/45 data-[state=open]:animate-[rise_.15s]" />
    <D.Content aria-describedby={description ? undefined : ""} className={cn("fixed inset-x-0 bottom-0 z-50 flex max-h-[94dvh] flex-col rounded-t-2xl bg-card text-ink shadow-2xl data-[state=open]:animate-[rise_.22s_ease-out] sm:inset-auto sm:left-1/2 sm:top-1/2 sm:w-[calc(100%-32px)] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl", wide ? "sm:max-w-4xl" : "sm:max-w-lg")}>
      <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-3.5"><div><D.Title className="pt-1.5 text-lg font-bold leading-tight">{title}</D.Title>{description && <D.Description className="mt-0.5 text-sm text-soft">{description}</D.Description>}</div><D.Close asChild><Button variant="ghost" size="icon" aria-label="Close" className="-mr-2"><X className="size-5" /></Button></D.Close></div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">{children}</div>
      {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3 pb-[max(12px,env(safe-area-inset-bottom))]">{footer}</div>}
    </D.Content></D.Portal></D.Root>;
}
export const Empty = ({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) => <div className="grid justify-items-center gap-2 px-6 py-12 text-center"><p className="text-lg font-bold">{title}</p>{children && <p className="max-w-md text-soft">{children}</p>}{action && <div className="mt-2">{action}</div>}</div>;
export const Notice = ({ tone = "warn", children }: { tone?: keyof typeof tones; children: ReactNode }) => <div className={cn("rounded-lg px-4 py-3 text-sm", tones[tone])} role={tone === "bad" ? "alert" : undefined}>{children}</div>;
