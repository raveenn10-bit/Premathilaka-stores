"use client";
import { Plus } from "lucide-react";
import { useState } from "react";
import { api, DataTable, FormDialog, Page, type Any } from "@/components/app/kit";
import { useSession } from "@/components/app/session";
import { Badge, Button, Empty } from "@/components/ui";
import { useApi } from "@/lib/client";
export default function Categories() {
  const s = useSession(), { data, loading, error, reload } = useApi<Any[]>("/categories"), [e, setE] = useState<Any | null>(null), up = (id: string | null) => data?.find((c) => c.id === id)?.name;
  return <Page title="Categories" intro="Categories group products at the till, on the website and in reports." actions={s.can("products.approve") && <Button onClick={() => setE({ is_active: 1, sort: (data?.length ?? 0) + 1 })}><Plus className="size-4" />Add a category</Button>}>
    <DataTable rows={data} loading={loading} error={error} name="Categories" search={["name", "name_si"]} onRow={setE} empty={<Empty title="No categories yet" />} cols={[{ key: "name", label: "Category", render: (c) => <>{c.name}{c.name_si && <span lang="si" className="block text-sm font-normal text-soft">{c.name_si}</span>}</>, value: (c) => c.name }, { key: "parent_id", label: "Inside", render: (c) => up(c.parent_id) ?? "—", value: (c) => up(c.parent_id) ?? "" }, { key: "products", label: "Products", right: true }, { key: "sort", label: "Order", right: true }, { key: "is_active", label: "Status", render: (c) => <Badge tone={c.is_active ? "good" : "neutral"}>{c.is_active ? "In use" : "Hidden"}</Badge>, value: (c) => (c.is_active ? "In use" : "Hidden") }]} />
    {e && <FormDialog title={e.id ? e.name : "Add a category"} data={e} onClose={() => setE(null)} fields={[{ name: "name", label: "Name", required: true }, { name: "name_si", label: "Sinhala name" }, { name: "parent_id", label: "Inside another category", kind: "select", options: (data ?? []).filter((c) => c.id !== e.id && !c.parent_id).map((c) => [c.id, c.name]) }, { name: "sort", label: "Order", kind: "int", hint: "Smaller numbers come first" }, { name: "is_active", label: "In use", kind: "switch" }]} onSubmit={async (v) => { await api(e.id ? `/categories/${e.id}` : "/categories", { method: e.id ? "PATCH" : "POST", body: { ...v, icon: e.icon ?? null, sort: v.sort ?? 0 } }); await reload(); }} />}</Page>;
}
