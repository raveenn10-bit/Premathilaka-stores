"use client";
import { Plus } from "lucide-react";
import { useState } from "react";
import { api, DataTable, FormDialog, Page, type Any } from "@/components/app/kit";
import { useSession } from "@/components/app/session";
import { Badge, Button } from "@/components/ui";
import { useApi } from "@/lib/client";
export default function Branches() {
  const s = useSession(), { data, loading, error, reload } = useApi<Any[]>("/branches"), [e, setE] = useState<Any | null>(null);
  return <Page title="Branches" intro="Enter the real name and address of each shop. A branch is on the website only when you switch it on." actions={<Button variant="outline" onClick={() => setE({ is_active: 1 })}><Plus className="size-4" />Add a branch</Button>}><DataTable rows={data} loading={loading} error={error} onRow={setE} cols={[{ key: "name", label: "Branch" }, { key: "address", label: "Address", render: (b) => b.address ?? <Badge tone="warn">Not entered</Badge> }, { key: "phone", label: "Phone" }, { key: "invoice_prefix", label: "Invoice prefix" }, { key: "st", label: "Status", render: (b) => <span className="flex gap-1"><Badge tone={b.is_active ? "good" : "neutral"}>{b.is_active ? "Open" : "Closed"}</Badge>{!!b.show_on_web && <Badge>Website</Badge>}</span> }]} />
    {e && <FormDialog title={e.id ? e.name : "Add a branch"} data={e} onClose={() => setE(null)} fields={[{ name: "name", label: "Branch name", required: true }, { name: "code", label: "Short code", required: true }, { name: "address", label: "Address", full: true }, { name: "phone", label: "Phone", kind: "tel" }, { name: "whatsapp", label: "WhatsApp", kind: "tel" }, { name: "hours", label: "Opening hours" }, { name: "invoice_prefix", label: "Invoice prefix", required: true, hint: "Used on new invoices only" }, { name: "map_url", label: "Google Maps link", full: true }, { name: "is_active", label: "In use", kind: "switch" }, { name: "show_on_web", label: "Show on the website", kind: "switch" }]} onSubmit={async (v) => { await api(e.id ? `/branches/${e.id}` : "/branches", { method: e.id ? "PATCH" : "POST", body: v }); await Promise.all([reload(), s.refresh()]); }} />}</Page>;
}
