"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Button, Empty } from "@/components/ui";
import { api } from "@/lib/client";
import type { ShopProduct } from "@/lib/server/routes/public";
import { useShop } from "./cart";
import { GridSkeleton, ProductGrid } from "./product";
export function Wishlist() {
  const { wish, ready, t, lang } = useShop(), [all, set] = useState<ShopProduct[] | null>(null), ids = wish.join();
  useEffect(() => { if (!ready) return; if (!ids) { set([]); return; } api<{ items: ShopProduct[] }>(`/public/products?ids=${ids}`).then((r) => set(r.items)).catch(() => set([])); }, [ids, ready]);
  const list = all?.filter((p) => wish.includes(p.id));
  return !list ? <GridSkeleton /> : list.length ? <ProductGrid items={list} t={t} lang={lang} /> : <Empty title={t.wishEmpty} action={<Button asChild><Link href="/products">{t.shop}</Link></Button>}>{t.wishEmptyBody}</Empty>;
}
